import { expect, test, type Page } from '@playwright/test';
import { boot, kev } from './kev';

/**
 * Grille tirée du top 10 mobile, mesurée sur le téléphone (le projet « ordinateur »
 * ignore ce fichier) : accueil à un seul gros bouton sous le pouce, un toucher avant
 * de jouer, main fantôme sur le joystick puis sur Saut, premier geste en moins de
 * 10 s, contrastes, cibles d'au moins 44 px, fin qui arrive en file et chute expliquée.
 */
type Raw = { mode: string; modeTimer: number; endingTimer: number; player: { x: number; y: number; hazardTimer: number }; progress: { tutorialDone: boolean } & Record<string, unknown> };
const raw = <T>(page: Page, fn: string): Promise<T> => page.evaluate(`(() => { const g = window.__kev.state(); ${fn} })()`) as Promise<T>;
const state = (page: Page): Promise<Raw> => raw<Raw>(page, 'return JSON.parse(JSON.stringify(g));');

/** Animations d'entrée terminées (les boucles sans fin, comme la main, sont ignorées) : la CI est plus lente. */
async function settle(page: Page): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

const lum = (c: number[]): number => {
  const f = (v: number): number => (v / 255 <= 0.03928 ? v / 255 / 12.92 : ((v / 255 + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(c[0] as number) + 0.7152 * f(c[1] as number) + 0.0722 * f(c[2] as number);
};
/** Contraste WCAG d'une couleur CSS (rgb ou rgba, alpha composé) sur un fond opaque. */
function contrast(css: string, bg: number[]): number {
  const [r, g, b, a = 1] = (css.match(/[\d.]+/g) ?? []).map(Number) as [number, number, number, number?];
  const c = [r, g, b].map((v, k) => v * a + (bg[k] as number) * (1 - a));
  const [hi, lo] = [lum(c), lum(bg)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}
const GLASS = [7, 9, 12]; // --glass : verre du tube, fond de la page, des fenêtres et des boutons
/** Fond d'un bouton : le verre sous sa teinte de phosphore éteint (pire cas : 40 % de --dim). */
const TINTED = [27, 22, 7];

/** Couleur du texte, atténuée par l'opacité de l'élément (rémanence d'un bouton au repos). */
async function readable(page: Page, selectors: string[], bg: number[]): Promise<void> {
  for (const sel of selectors) {
    const css = await page.locator(sel).first().evaluate((el) => {
      const st = getComputedStyle(el);
      const [r, g, b, a = '1'] = st.color.match(/[\d.]+/g) ?? [];
      return `rgba(${r}, ${g}, ${b}, ${Number(a) * Number(st.opacity)})`;
    });
    expect(contrast(css, bg), `contraste de « ${sel} »`).toBeGreaterThanOrEqual(4.5);
  }
}

/** Plus petite dimension des éléments visibles de `sel`. */
const smallest = (page: Page, sel: string): Promise<number> =>
  page.evaluate((s) => {
    let min = Infinity;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(s))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) min = Math.min(min, r.width, r.height);
    }
    return min;
  }, sel);

async function center(page: Page, sel: string): Promise<{ x: number; y: number }> {
  const b = await page.locator(sel).boundingBox();
  if (!b) throw new Error(`${sel} introuvable`);
  return { x: b.x + b.width / 2, y: b.y + b.height / 2 };
}

/** Le bouton principal : un seul, centré entre 72 et 79 % de la hauteur, au moins 240 × 52 ; toute cible du titre fait 48 px au moins. */
async function heroPlacement(page: Page, id: string): Promise<void> {
  const h = (page.viewportSize() as { height: number }).height;
  await expect(page.locator('.title-screen .btn.hero')).toHaveCount(1);
  const hero = page.locator(`#${id}`);
  await expect(hero).toHaveClass(/hero/);
  await settle(page);
  const b = await hero.boundingBox();
  if (!b) throw new Error('pas de bouton principal');
  const c = (b.y + b.height / 2) / h;
  expect(c, 'centre du bouton principal (part de la hauteur)').toBeGreaterThanOrEqual(0.72);
  expect(c).toBeLessThanOrEqual(0.79);
  expect(b.width).toBeGreaterThanOrEqual(240);
  expect(b.height).toBeGreaterThanOrEqual(52);
  expect(await smallest(page, '.title-screen button')).toBeGreaterThanOrEqual(48);
}

test('grille : un gros bouton, un toucher avant de jouer, main fantôme sur le joystick puis sur Saut, en moins de 10 s', async ({ page }) => {
  const t0 = Date.now();
  const errors = await boot(page);
  await heroPlacement(page, 'b-play');
  // Le verbe du jeu : on sonde la cité. Le lettrage est celui de l'instrument.
  await expect(page.locator('#b-play')).toHaveText('Sonder');
  expect(await page.locator('#b-play').evaluate((el) => getComputedStyle(el).fontFamily)).toContain('Share Tech Mono');
  expect(await page.evaluate(() => document.fonts.check('16px "Share Tech Mono"'))).toBe(true);
  // Lisible même au repos : « Options » n'a pas la main, sa rémanence compte dans le contraste.
  await expect(page.locator('#b-options')).toHaveClass(/echo/);
  await readable(page, ['.hint', '.version', '.subtitle', '.con-data'], GLASS);
  await readable(page, ['.title-more .btn', '.btn.hero', '.logo-text'], TINTED);

  // Un seul toucher entre l'accueil et le jeu.
  let touches = 0;
  await page.locator('#b-play').tap();
  touches++;
  await expect.poll(() => kev(page, (k) => k.state()?.mode)).toBe('play');
  expect(touches).toBeLessThanOrEqual(2);
  expect(await kev(page, (k) => k.ui())).toBe('none');

  // La main désigne le joystick, le reste s'assombrit (filtre, pas opacité), la consigne est lisible.
  const coach = page.locator('#coach');
  await expect(coach).toHaveAttribute('data-target', 'stick');
  const hand = page.getByTestId('main-guide');
  await expect(hand).toBeVisible();
  await expect(page.locator('.stick-base')).toHaveClass(/guide-on/);
  await expect(page.locator('.tb-attack')).toHaveCSS('filter', 'brightness(0.45) saturate(0.6)');
  await expect(page.locator('.coach-label')).toHaveText(/Glisse/);
  await readable(page, ['.coach-label'], GLASS);
  expect(await smallest(page, '.tb, .tb-small')).toBeGreaterThanOrEqual(44);
  expect(await coach.evaluate((el) => getComputedStyle(el).pointerEvents)).toBe('none');

  // Le doigt posé sur la main atteint le joystick : glisser vers la droite fait marcher Lio.
  const hc = await center(page, '[data-testid="main-guide"]');
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x as number, y as number)?.closest('.stick-zone'), [hc.x, hc.y])).toBe(true);
  const x0 = (await state(page)).player.x;
  const cdp = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', pts: { x: number; y: number }[]) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map((p, id) => ({ ...p, id })) });
  await touch('touchStart', [hc]);
  await touch('touchMove', [{ x: hc.x + 30, y: hc.y }]);
  await touch('touchMove', [{ x: hc.x + 60, y: hc.y }]);
  await expect.poll(async () => (await state(page)).player.x, { timeout: 5000 }).toBeGreaterThan(x0 + 4);
  await touch('touchEnd', []);
  expect(Date.now() - t0, 'premier geste en moins de 10 s').toBeLessThan(10_000);

  // Deuxième règle : la main passe sur Saut ; toucher à travers elle fait sauter Lio.
  await expect(coach).toHaveAttribute('data-target', 'jump');
  await expect(page.locator('.tb-jump')).toHaveClass(/guide-on/);
  await settle(page);
  const jc = await center(page, '[data-testid="main-guide"]');
  expect(await page.evaluate(([x, y]) => !!document.elementFromPoint(x as number, y as number)?.closest('.tb-jump'), [jc.x, jc.y])).toBe(true);
  await expect.poll(async () => (await kev(page, (k) => k.state()?.player.onGround))).toBe(true);
  const y0 = (await state(page)).player.y;
  await page.touchscreen.tap(jc.x, jc.y);
  await expect.poll(async () => (await state(page)).player.y, { timeout: 3000 }).toBeLessThan(y0 - 8);

  // Le guidage disparaît, l'éclairage aussi, et le drapeau est enregistré.
  await expect(hand).toBeHidden();
  await expect(page.locator('.touch.guiding')).toHaveCount(0);
  await expect(page.locator('.tb-attack')).toHaveCSS('filter', 'none');
  await expect.poll(async () => (await state(page)).progress.tutorialDone).toBe(true);
  await expect.poll(() => page.evaluate(() => localStorage.getItem('kevecho.save.0') ?? '')).toContain('"tutorialDone":true');

  // Il ne revient pas : ni en reprenant la partie, ni sur un autre emplacement.
  await page.reload();
  await heroPlacement(page, 'b-continue');
  await page.locator('#b-continue').tap();
  await expect.poll(() => kev(page, (k) => k.state()?.mode)).toBe('play');
  await page.waitForTimeout(400);
  await expect(hand).toBeHidden();
  await kev(page, (k) => k.start(1, true));
  await page.waitForTimeout(400);
  await expect(hand).toBeHidden();
  expect(errors.filter((e) => !e.includes('404') && !e.includes('Failed to load'))).toEqual([]);
});

test.describe('petit téléphone (640 × 360)', () => {
  test.use({ viewport: { width: 640, height: 360 } });
  test('grille : le bouton principal reste sous le pouce, les boutons discrets ne débordent pas', async ({ page }) => {
    await boot(page);
    await heroPlacement(page, 'b-play');
    await kev(page, (k) => {
      k.start(0, true);
      k.save();
    });
    await page.reload();
    await heroPlacement(page, 'b-continue');
    const fits = await page.evaluate(() => [...document.querySelectorAll('.title-screen button, .hint, .version')].every((el) => {
      const r = el.getBoundingClientRect();
      return r.left >= 0 && r.right <= innerWidth && r.top >= 0 && r.bottom <= innerHeight;
    }));
    expect(fits).toBe(true);
    // Aucun libellé ne déborde de son bouton, et le verbe tient sur une ligne.
    await expect(page.locator('#b-continue')).toHaveText("Reprendre l'écho");
    const clipped = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.title-screen button')].filter((el) => el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight).map((el) => el.id));
    expect(clipped).toEqual([]);
    expect((await page.locator('#b-continue').boundingBox())?.height).toBeLessThanOrEqual(60);
    await readable(page, ['.title-more .btn', '.btn.hero'], TINTED);
    // Les lignes des options (curseurs, interrupteurs) se touchent sur toute leur hauteur.
    await page.locator('#b-options').tap();
    await settle(page);
    expect(await smallest(page, '.screen .row')).toBeGreaterThanOrEqual(44);
  });
});

test('grille : la fin arrive en file, nomme l’exploit et finit sur ce qui reste à trouver', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await raw(page, "Object.assign(g.progress, { playFrames: 60 * 60 * 95, deaths: 12, notes: 431 }); for (const b of ['gardien','reine','leviathan','fondeur','sourdine']) g.progress.bosses[b] = true; g.mode = 'ending'; g.endingTimer = 151;");
  await expect(page.locator('.panel.ending')).toBeVisible();
  await expect(page.getByTestId('surtitre')).not.toBeEmpty();
  await expect(page.getByTestId('exploit')).toContainText('Cinq gardiens vaincus en 1 h 35, en 12 chutes');
  await expect(page.getByTestId('suite')).toContainText('Pour atteindre 100 %');
  // Une ligne toutes les 300 ms, dans l'ordre, la suite en dernier.
  const items = page.locator('.ending.file [style*="--i"]');
  const ranks = await items.evaluateAll((els) => els.map((e) => Number((e as HTMLElement).style.getPropertyValue('--i'))));
  expect(ranks[0]).toBe(0);
  ranks.slice(1).forEach((r, i) => expect(r - (ranks[i] as number)).toBeGreaterThanOrEqual(0));
  expect(new Set(ranks).size).toBeGreaterThanOrEqual(8);
  await expect(items.last()).toHaveAttribute('data-testid', 'suite');
  const last = Math.max(...ranks);
  expect(parseFloat(await items.last().evaluate((e) => getComputedStyle(e).animationDelay))).toBeCloseTo(last * 0.3, 2);
  await settle(page);
  await readable(page, ['.ending .kicker', '.ending .feat', '.ending .reward', '.ending .thanks', '.ending .stats span'], GLASS);
  // Après une victoire, on revient au titre (pas de « Revanche ») ; le bouton répond tout de suite.
  const back = page.locator('#b-title');
  await expect(back).toHaveText('Retour au titre');
  await expect(back).toHaveClass(/hero/);
  await back.tap();
  await expect.poll(() => kev(page, (k) => k.ui())).toBe('title');
});

test('grille : en mouvement réduit, la fin s’affiche d’un coup', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await raw(page, "g.mode = 'ending'; g.endingTimer = 151;");
  await expect(page.getByTestId('suite')).toBeVisible();
  expect(await page.getByTestId('suite').evaluate((e) => getComputedStyle(e).animationDelay)).toBe('0s');
});

test('grille : la chute dit pourquoi et la partie repart seule, sans toucher', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await expect.poll(() => kev(page, (k) => k.state()?.player.onGround)).toBe(true);
  await raw(page, "g.player.hazardTimer = 28; g.player.hp = 0; g.mode = 'dead'; g.modeTimer = 0;");
  await expect(page.locator('.death .why')).toContainText('Pointes et eaux noires');
  await readable(page, ['.death .why'], GLASS);
  await expect.poll(() => kev(page, (k) => k.state()?.mode), { timeout: 8000 }).toBe('play');
  await expect(page.locator('.death')).toHaveCount(0);
});
