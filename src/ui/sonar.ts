/**
 * Signature de l'interface : une onde part de l'émetteur de l'écran, et chaque
 * bouton s'allume quand elle le touche. Ce module ne fait que des calculs de
 * mise en page, au montage d'un écran et au redimensionnement (jamais par
 * image) ; l'animation elle-même est en CSS (skin/phosphore.css), sur
 * `transform` et `opacity` seulement.
 *
 * Accessibilité : un bouton reste toujours dans le document, atteignable au
 * clavier, à la manette et au doigt. Au repos il garde une rémanence lisible,
 * celui qui a la main est à pleine lumière, et en mouvement réduit tout est fixe.
 */

/** Temps que met l'onde à atteindre le point le plus éloigné de l'écran. */
export const PING_SECONDS = 1.4;
/** Rayon du disque `.ping-wave` avant mise à l'échelle (px, voir phosphore.css). */
const WAVE_RADIUS = 100;
const TARGETS = '.btn, .slot';

/** Retard (s) du passage de l'onde à `dist` px de l'émetteur, pour une portée de `reach` px. */
export function pingDelay(dist: number, reach: number): number {
  if (!(reach > 0) || !(dist > 0)) return 0;
  return Math.min(1, dist / reach) * PING_SECONDS;
}

/** Portée : distance de l'émetteur au coin le plus éloigné d'un écran `w` × `h`. */
export function pingReach(ex: number, ey: number, w: number, h: number): number {
  return Math.hypot(Math.max(ex, w - ex), Math.max(ey, h - ey));
}

function keepLit(target: EventTarget | null): void {
  if (target instanceof Element) target.closest('.echo')?.classList.add('warm');
}

/**
 * Pose l'onde d'un écran et cale chaque bouton sur son passage. L'émetteur est
 * l'élément `[data-emit]`, sinon le plot en tête de fenêtre, sinon le centre.
 * `warm` : écran redessiné sur place (boutique après un achat), les boutons ne
 * repartent pas du noir.
 */
export function armSonar(screen: HTMLElement, warm = false): void {
  const r = screen.getBoundingClientRect();
  if (r.width === 0 || r.height === 0) return;
  let ex = r.width / 2;
  let ey = r.height / 2;
  const emit = screen.querySelector<HTMLElement>('[data-emit]');
  const head = screen.querySelector<HTMLElement>('.panel h2');
  if (emit) {
    const e = emit.getBoundingClientRect();
    ex = e.left + e.width / 2 - r.left;
    ey = e.top + e.height / 2 - r.top;
  } else if (head) {
    const e = head.getBoundingClientRect();
    ex = e.left + 5 - r.left;
    ey = e.top + e.height / 2 - r.top;
  }
  const reach = pingReach(ex, ey, r.width, r.height);
  let wave = screen.querySelector<HTMLElement>(':scope > .ping-field > .ping-wave');
  if (!wave) {
    // L'onde grandit bien au-delà de l'écran : elle vit dans un champ qui la rogne, sinon
    // elle rendrait l'écran défilable et les boutons glisseraient sous le doigt à chaque cycle.
    const field = document.createElement('div');
    field.className = 'ping-field';
    field.setAttribute('aria-hidden', 'true');
    wave = document.createElement('div');
    wave.className = 'ping-wave';
    field.append(wave);
    screen.prepend(field);
    // Un bouton déjà apparu, ciblé ou survolé ne repart plus du noir : quand il perd
    // la main, il retombe à sa rémanence, jamais à zéro.
    screen.addEventListener('animationend', (e) => {
      if (e.animationName === 'echo-in') keepLit(e.target);
    });
    screen.addEventListener('focusin', (e) => keepLit(e.target));
    screen.addEventListener('pointerover', (e) => keepLit(e.target));
  }
  wave.style.setProperty('--px', `${ex.toFixed(1)}px`);
  wave.style.setProperty('--py', `${ey.toFixed(1)}px`);
  wave.style.setProperty('--ps', (reach / WAVE_RADIUS).toFixed(2));
  screen.querySelectorAll<HTMLElement>(TARGETS).forEach((el) => {
    const b = el.getBoundingClientRect();
    const d = Math.hypot(b.left + b.width / 2 - r.left - ex, b.top + b.height / 2 - r.top - ey);
    el.style.setProperty('--pd', `${pingDelay(d, reach).toFixed(2)}s`);
    el.classList.add('echo');
    if (warm || el === document.activeElement) el.classList.add('warm');
  });
}
