import type { Renderer } from './renderer';

/**
 * Taille du canevas et qualité automatique : devicePixelRatio plafonné
 * (2, ou 1 en économie), et baisse de résolution si l'appareil peine.
 */
export class Display {
  dpr = 1;
  /** Mesure de perf glissante (somme et nombre d'images), sans tableau à remplir. */
  private perfSum = 0;
  private perfCount = 0;

  constructor(private canvas: HTMLCanvasElement, private renderer: Renderer) {}

  resize(lowQuality: boolean): void {
    this.dpr = Math.min(window.devicePixelRatio || 1, lowQuality ? 1 : 2);
    this.applySize();
  }

  private applySize(): void {
    this.canvas.width = Math.round(window.innerWidth * this.dpr);
    this.canvas.height = Math.round(window.innerHeight * this.dpr);
    this.renderer.resize(this.canvas.width, this.canvas.height);
  }

  /** Canevas de la carte à la taille de l'écran (redimensionné seulement s'il le faut). */
  sizeMapCanvas(c: HTMLCanvasElement): void {
    const w = Math.round(window.innerWidth * this.dpr);
    const h = Math.round(window.innerHeight * this.dpr);
    if (c.width !== w || c.height !== h) {
      c.width = w;
      c.height = h;
    }
  }

  /** Qualité automatique, appelée à chaque image de jeu (hors pause). */
  trackPerf(dt: number): void {
    this.perfSum += dt;
    // Bilan toutes les 120 images, ou toutes les 2 s si l'appareil peine : à 3 images/s, attendre
    // 120 images laissait le joueur 40 s dans un jeu saccadé avant la première baisse de qualité.
    if (++this.perfCount < 120 && this.perfSum < 2000) return;
    const avg = this.perfSum / this.perfCount;
    this.perfSum = 0;
    this.perfCount = 0;
    const r = this.renderer;
    if (avg > 22 && r.quality > 0.6) {
      r.quality = Math.max(0.6, r.quality - 0.2);
      r.particles.density = Math.max(0.4, r.particles.density - 0.3);
      if (this.dpr > 1) {
        this.dpr = Math.max(1, this.dpr - 0.5);
        this.applySize();
      }
    }
  }
}
