import { expect, type Page } from '@playwright/test';

/** API de test exposée par le jeu (window.__kev). */
export interface Kev {
  state(): { mode: string; roomId: string; frame: number; player: { x: number; y: number; vy: number; hp: number; onGround: boolean }; progress: { abilities: Record<string, boolean>; visited: Record<string, boolean> } } | null;
  ui(): string;
  start(slot?: number, fresh?: boolean): void;
  press(frames: Record<string, boolean>[]): void;
  teleport(room: string, x: number, feetY: number): void;
  grant(abilities: string[], bosses?: string[]): void;
  save(): void;
  replay(text: string): { mode: string; frame: number };
  loop(): LoopStats;
}

/** Compteurs cumulés de la boucle de jeu (voir App.loop dans src/main.ts). */
export interface LoopStats {
  steps: number;
  lostMs: number;
  workMs: number;
  frames: number;
  /** Date (horloge de la page) de la dernière image traitée. */
  now: number;
  paused: boolean;
}

/**
 * Cadence de simulation mesurée dans la page : pas simulés par seconde de
 * temps réellement disponible (on retire le temps que la boucle a dû
 * abandonner quand le navigateur a gelé plus de 100 ms). Une machine
 * surchargée ne fausse donc pas la mesure ; si elle laisse moins de
 * `minMs` utiles, on recommence (jusqu'à 4 fois).
 */
export async function simRate(page: Page, ms = 1500, minMs = 900): Promise<{ rate: number; effectiveMs: number; tries: number }> {
  let last = { rate: 0, effectiveMs: 0, tries: 0 };
  for (let tries = 1; tries <= 4; tries++) {
    const r = await page.evaluate(async (wait) => {
      const k = (window as unknown as { __kev: { loop(): LoopStats } }).__kev;
      const a = k.loop();
      await new Promise((res) => setTimeout(res, wait));
      const b = k.loop();
      const effectiveMs = b.now - a.now - (b.lostMs - a.lostMs);
      return { steps: b.steps - a.steps, effectiveMs, paused: a.paused || b.paused };
    }, ms);
    if (r.paused) throw new Error('la partie était en pause pendant la mesure');
    last = { rate: (r.steps * 1000) / Math.max(1, r.effectiveMs), effectiveMs: r.effectiveMs, tries };
    if (r.effectiveMs >= minMs) return last;
  }
  return last;
}

export async function kev<T>(page: Page, fn: (k: Kev) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__kev)`) as Promise<T>;
}

/** Ouvre le jeu et collecte les erreurs de la page. */
export async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  // Machine partagée : s'assurer que le serveur sert bien ce jeu.
  await expect(page).toHaveTitle('Résonance');
  await expect(page.locator('.title-screen')).toBeVisible();
  return errors;
}

/** Erreurs réelles (les illustrations manquantes ont un rendu de repli). */
export function realErrors(errors: string[]): string[] {
  return errors.filter((e) => !e.includes('404') && !e.includes('Failed to load'));
}

/** Attend que la boucle de jeu ait simulé `n` pas de plus. */
export async function simSteps(page: Page, n: number): Promise<void> {
  const s0 = await kev(page, (k: Kev) => k.loop().steps);
  await expect.poll(() => kev(page, (k: Kev) => k.loop().steps), { timeout: 10_000 }).toBeGreaterThanOrEqual(s0 + n);
}
