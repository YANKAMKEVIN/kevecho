import { expect, test, type Page } from '@playwright/test';
import { boot } from './kev';

/**
 * Signature de l'habillage « écran de sonar » : les boutons s'allument au passage
 * de l'onde. Ce fichier vérifie qu'elle ne coûte rien en accessibilité : un bouton
 * est toujours atteignable, celui qui a la main est net, les autres gardent une
 * rémanence lisible, et tout est fixe en mouvement réduit.
 */
const focused = (page: Page): Promise<string> => page.evaluate(() => document.activeElement?.id ?? '');

test('onde du sonar : le bouton qui a la main reste net, les autres gardent leur rémanence', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await boot(page);
  await expect.poll(() => focused(page)).toBe('b-play');
  const look = (id: string): Promise<{ opacity: number; anim: string; delay: number; echo: boolean }> =>
    page.locator(`#${id}`).evaluate((el) => {
      const st = getComputedStyle(el);
      return { opacity: Number(st.opacity), anim: st.animationName, delay: parseFloat(st.getPropertyValue('--pd')), echo: el.classList.contains('echo') };
    });
  // Une onde par écran, qui ne prend jamais le pointeur, et part du centre de la lunette.
  const wave = page.locator('.title-screen > .ping-wave');
  await expect(wave).toHaveCount(1);
  await expect(wave).toHaveCSS('pointer-events', 'none');
  const core = await page.locator('.scope-core').boundingBox();
  if (!core) throw new Error('pas d\'émetteur');
  expect(parseFloat(await wave.evaluate((el) => (el as HTMLElement).style.getPropertyValue('--px')))).toBeCloseTo(core.x + core.width / 2, 0);
  // Le bouton ciblé : pleine lumière, aucune animation. L'autre : calé sur l'onde, jamais sous sa rémanence une fois apparu.
  expect(await look('b-play')).toMatchObject({ opacity: 1, anim: 'none', echo: true });
  const rest = await look('b-options');
  expect(rest.echo).toBe(true);
  expect(rest.anim).toContain('echo');
  expect(rest.delay).toBeGreaterThan(0);
  expect(rest.delay).toBeLessThanOrEqual(1.4);
  // « Options » est plus loin de l'émetteur que le bouton principal : l'onde l'atteint après.
  expect(rest.delay).toBeGreaterThan((await look('b-play')).delay);
  await page.waitForTimeout(2000);
  const o = (await look('b-options')).opacity;
  expect(o).toBeGreaterThanOrEqual(0.69);
  expect(o).toBeLessThanOrEqual(1);
  // La main passe à « Options » : il devient net à son tour, et reste atteignable avant comme après.
  await page.keyboard.press('ArrowDown');
  expect(await look('b-options')).toMatchObject({ opacity: 1, anim: 'none' });
  expect((await look('b-play')).opacity).toBeGreaterThanOrEqual(0.69);
  // Chaque menu a son onde : les options, ouvertes à Entrée, partent du plot de l'en-tête.
  await page.keyboard.press('Enter');
  await expect(page.locator('input[data-set="music"]')).toBeVisible();
  await expect(page.locator('.screen > .ping-wave')).toHaveCount(1);
  await expect(page.locator('#b-back')).toHaveClass(/echo/);
  // Le premier élément (curseur Musique) a la main et son anneau de focus est visible.
  expect(await page.evaluate(() => getComputedStyle(document.activeElement as HTMLElement).outlineStyle)).toBe('solid');
});

test('onde du sonar : en mouvement réduit, tout est affiché fixe', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await boot(page);
  await expect(page.locator('.title-screen > .ping-wave')).toBeHidden();
  const all = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('.title-screen .echo')].map((el) => [getComputedStyle(el).opacity, getComputedStyle(el).animationName]));
  expect(all.length).toBeGreaterThanOrEqual(2);
  for (const [opacity, anim] of all) {
    expect(opacity).toBe('1');
    expect(anim).toBe('none');
  }
  await page.keyboard.press('ArrowDown');
  await page.keyboard.press('Enter');
  await expect(page.locator('#b-back')).toHaveCSS('opacity', '1');
});
