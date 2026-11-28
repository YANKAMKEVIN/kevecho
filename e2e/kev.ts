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
  await expect(page.locator('.title-screen')).toBeVisible();
  return errors;
}

/** Erreurs réelles (les illustrations manquantes ont un rendu de repli). */
export function realErrors(errors: string[]): string[] {
  return errors.filter((e) => !e.includes('404') && !e.includes('Failed to load'));
}
