import { readFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { boot, kev, realErrors } from './kev';

const REPLAY = readFileSync(new URL('../tests/bot/partie-complete.replay', import.meta.url), 'utf8');

test('la partie complète enregistrée se termine dans le navigateur', async ({ page }) => {
  const errors = await boot(page);
  const r = await page.evaluate(`window.__kev.replay(${JSON.stringify(REPLAY)})`) as { mode: string; frame: number };
  expect(r.mode).toBe('ending');
  expect(r.frame).toBeGreaterThan(60 * 60 * 5);
  // L'écran de fin s'affiche après l'animation finale, puis le retour au titre fonctionne.
  await expect(page.locator('.panel.ending')).toBeVisible({ timeout: 15_000 });
  await expect(page.locator('.panel.ending')).toContainText('Le Grand Carillon chante');
  expect(await kev(page, (k) => Object.keys(k.state()?.progress.abilities ?? {}).length)).toBe(5);
  await page.locator('#b-title').click();
  await expect(page.locator('.title-screen')).toBeVisible();
  expect(realErrors(errors)).toEqual([]);
});
