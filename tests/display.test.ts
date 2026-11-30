import { afterEach, describe, expect, it, vi } from 'vitest';
import { Display } from '../src/render/display';
import type { Renderer } from '../src/render/renderer';

/** Qualité automatique : un appareil qui peine baisse sa résolution vite, pas après 120 images. */
describe('qualité automatique', () => {
  afterEach(() => vi.unstubAllGlobals());

  const monte = () => {
    vi.stubGlobal('window', { innerWidth: 800, innerHeight: 400, devicePixelRatio: 2 });
    const canvas = { width: 0, height: 0 } as HTMLCanvasElement;
    const renderer = { quality: 1, particles: { density: 1 }, resize: vi.fn() } as unknown as Renderer;
    const d = new Display(canvas, renderer);
    d.resize(false);
    return { d, canvas, renderer };
  };

  it('à 3 images/s, la résolution baisse dès 2 secondes de jeu', () => {
    const { d, canvas, renderer } = monte();
    expect(canvas.width).toBe(1600);
    for (let i = 0; i < 7; i++) d.trackPerf(333);
    expect(d.dpr).toBe(1.5);
    expect(canvas.width).toBe(1200);
    expect(renderer.quality).toBeCloseTo(0.8);
    for (let i = 0; i < 7; i++) d.trackPerf(333);
    expect(d.dpr).toBe(1);
  });

  it('à 60 images/s, rien ne change', () => {
    const { d, renderer } = monte();
    for (let i = 0; i < 600; i++) d.trackPerf(16.7);
    expect(d.dpr).toBe(2);
    expect(renderer.quality).toBe(1);
  });
});
