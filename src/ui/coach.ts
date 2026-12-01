import { GUIDE_TEXT, type GuideTarget } from './guide';

/** Main fantôme : index tendu, bout du doigt en (20, 3) sur 64 × 72. */
const HAND = `<svg class="coach-hand" data-testid="main-guide" viewBox="0 0 64 72" aria-hidden="true">
  <path d="M14 9A6 6 0 0 1 26 9V28A5 5 0 0 1 36 30A5 5 0 0 1 46 33A5 5 0 0 1 54 38V52C54 62 47 69 37 69H31C25 69 21 66 18 61L8 47A5 5 0 0 1 15 40L14 39Z"
    fill="#f4ead2" stroke="#10142a" stroke-width="3" stroke-linejoin="round"/>
  <path d="M26 30V42M36 31V43M46 34V44" stroke="#10142a" stroke-width="2.4" stroke-linecap="round" fill="none"/>
</svg>`;

/**
 * Affichage du premier geste guidé : cible éclairée, reste de l'écran assombri,
 * main fantôme et consigne. Rien de tout cela ne prend le doigt
 * (`pointer-events: none`) : toucher « à travers » la main joue normalement.
 * `show` est appelé à chaque image : il ne touche au DOM que si la cible change.
 */
export class Coach {
  private target: GuideTarget | null = null;
  private touch = false;
  private spot: HTMLElement;
  private label: HTMLElement;

  constructor(private root: HTMLElement, private touchRoot: HTMLElement) {
    root.innerHTML = `<div class="coach-spot"></div>${HAND}<div class="coach-label" role="status"></div>`;
    this.spot = root.querySelector('.coach-spot') as HTMLElement;
    this.label = root.querySelector('.coach-label') as HTMLElement;
    root.hidden = true;
    window.addEventListener('resize', () => this.place());
  }

  show(target: GuideTarget | null, touch: boolean): void {
    if (target === this.target && touch === this.touch) return;
    this.target = target;
    this.touch = touch;
    this.root.hidden = !target;
    this.root.dataset.target = target ?? '';
    this.root.classList.toggle('keys', !touch);
    this.touchRoot.classList.toggle('guiding', !!target && touch);
    for (const el of Array.from(this.touchRoot.querySelectorAll('.guide-on'))) el.classList.remove('guide-on');
    if (!target) return;
    this.label.textContent = GUIDE_TEXT[touch ? 'touch' : 'keys'][target];
    this.targetEl()?.classList.add('guide-on');
    this.place();
  }

  private targetEl(): HTMLElement | null {
    if (!this.target || !this.touch) return null;
    return this.touchRoot.querySelector<HTMLElement>(this.target === 'stick' ? '.stick-base' : '.tb-jump');
  }

  /** Cible éclairée et main posées sur l'élément désigné (au doigt seulement). */
  private place(): void {
    const el = this.targetEl();
    if (!el) return;
    const r = el.getBoundingClientRect();
    const pad = 10;
    const s = this.spot.style;
    s.left = `${r.left - pad}px`;
    s.top = `${r.top - pad}px`;
    s.width = `${r.width + pad * 2}px`;
    s.height = `${r.height + pad * 2}px`;
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    this.root.style.setProperty('--cx', `${cx}px`);
    this.root.style.setProperty('--cy', `${cy}px`);
    // Consigne au-dessus de la cible, gardée dans l'écran.
    const half = Math.min(150, innerWidth / 2 - 12);
    this.label.style.left = `${Math.min(Math.max(cx, half + 12), innerWidth - half - 12)}px`;
    this.label.style.top = `${Math.max(12, r.top - pad - 56)}px`;
  }
}
