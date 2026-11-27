import { expect, test, type Page } from '@playwright/test';

interface Kev {
  state(): { mode: string; roomId: string; frame: number; player: { x: number; hp: number }; progress: { abilities: Record<string, boolean>; visited: Record<string, boolean> } } | null;
  ui(): string;
  start(slot?: number, fresh?: boolean): void;
  press(frames: Record<string, boolean>[]): void;
  teleport(room: string, x: number, feetY: number): void;
  grant(abilities: string[], bosses?: string[]): void;
  save(): void;
}

async function kev<T>(page: Page, fn: (k: Kev) => T): Promise<T> {
  return page.evaluate(`(${fn.toString()})(window.__kev)`) as Promise<T>;
}

async function boot(page: Page): Promise<string[]> {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  await page.goto('./');
  await expect(page.locator('.title-screen')).toBeVisible();
  return errors;
}

test('écran titre puis nouvelle partie', async ({ page }) => {
  const errors = await boot(page);
  await expect(page.locator('.subtitle')).toHaveText('Rallume les cloches de la cité engloutie');
  await page.locator('#b-play').click();
  await expect(page.locator('.title-screen')).toHaveCount(0);
  await expect.poll(() => kev(page, (k) => k.state()?.frame ?? 0)).toBeGreaterThan(30);
  expect(await kev(page, (k) => k.state()?.roomId)).toBe('sanct');
  expect(errors.filter((e) => !e.includes('404') && !e.includes('Failed to load'))).toEqual([]);
});

test('la boucle tourne à 60 images par seconde de simulation', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  const f0 = await kev(page, (k) => k.state()?.frame ?? 0);
  await page.waitForTimeout(1000);
  const f1 = await kev(page, (k) => k.state()?.frame ?? 0);
  expect(f1 - f0).toBeGreaterThan(40);
  expect(f1 - f0).toBeLessThan(75);
});

test('déplacement au clavier ou au tactile', async ({ page, isMobile }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await page.waitForTimeout(300);
  const x0 = await kev(page, (k) => k.state()?.player.x ?? 0);
  if (isMobile) {
    const zone = page.locator('.stick-zone');
    await expect(zone).toBeVisible();
    await expect(page.locator('.tb-jump')).toBeVisible();
    const box = await zone.boundingBox();
    if (!box) throw new Error('pas de zone de joystick');
    const cx = box.x + 90;
    const cy = box.y + box.height - 90;
    await page.mouse.move(cx, cy);
    await page.mouse.down();
    await page.mouse.move(cx + 40, cy, { steps: 4 });
    await page.waitForTimeout(600);
    await page.mouse.up();
  } else {
    await page.keyboard.down('ArrowRight');
    await page.waitForTimeout(600);
    await page.keyboard.up('ArrowRight');
  }
  const x1 = await kev(page, (k) => k.state()?.player.x ?? 0);
  expect(x1 - x0).toBeGreaterThan(40);
});

test('pause, options et retour au titre avec sauvegarde', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await page.waitForTimeout(200);
  await kev(page, (k) => {
    k.grant(['elan', 'agrippe']);
    k.save();
  });
  await page.keyboard.press('Escape');
  await expect(page.locator('#b-resume')).toBeVisible();
  const frozen = await kev(page, (k) => k.state()?.frame ?? 0);
  await page.waitForTimeout(300);
  expect(await kev(page, (k) => k.state()?.frame ?? 0)).toBe(frozen);
  await page.locator('#b-options').click();
  await expect(page.locator('input[data-set="music"]')).toBeVisible();
  await page.locator('#b-back').click();
  await page.locator('#b-quit').click();
  await expect(page.locator('#b-continue')).toBeVisible();
  await page.reload();
  await expect(page.locator('#b-continue')).toBeVisible();
  await page.locator('#b-continue').click();
  await expect.poll(() => kev(page, (k) => Object.keys(k.state()?.progress.abilities ?? {}).sort().join(','))).toBe('agrippe,elan');
});

test('sauvegarde corrompue : repli sur la copie de secours', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await page.waitForTimeout(200);
  await kev(page, (k) => {
    k.grant(['elan']);
    k.save();
    k.save();
  });
  await page.evaluate(() => localStorage.setItem('kevecho.save.0', '{"v":2,"checksum":"faux","data":{}}'));
  await page.reload();
  await page.locator('#b-continue').click();
  await expect.poll(() => kev(page, (k) => !!k.state()?.progress.abilities.elan)).toBe(true);
});

test('carte et dialogue', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await page.waitForTimeout(200);
  await page.keyboard.press('KeyM');
  await expect(page.locator('.map-screen canvas')).toBeVisible();
  await page.locator('#b-close').click();
  await expect(page.locator('.map-screen')).toHaveCount(0);
  // Mère Carillon : on se place à côté et on appuie sur Haut.
  await kev(page, (k) => k.teleport('sanct', 19 * 16 + 8, 14 * 16));
  await page.waitForTimeout(200);
  await kev(page, (k) => k.press([{ up: true }, {}]));
  await expect(page.locator('.dialog')).toBeVisible();
  await expect(page.locator('.dialog .who')).toHaveText('Mère Carillon');
  for (let i = 0; i < 8 && (await page.locator('.dialog').count()) > 0; i++) {
    await page.locator('.dialog').click();
    await page.waitForTimeout(120);
  }
  await expect(page.locator('.dialog')).toHaveCount(0);
});

test('le jeu remplit l\'écran sans défilement', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  const size = await page.evaluate(() => ({ sw: document.documentElement.scrollWidth, w: window.innerWidth, sh: document.documentElement.scrollHeight, h: window.innerHeight }));
  expect(size.sw).toBeLessThanOrEqual(size.w);
  expect(size.sh).toBeLessThanOrEqual(size.h);
});
