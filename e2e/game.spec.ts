import { expect, test } from '@playwright/test';
import { boot, kev, realErrors, simRate, simSteps } from './kev';

test('écran titre puis nouvelle partie', async ({ page }) => {
  const errors = await boot(page);
  await expect(page.locator('.subtitle')).toHaveText('Rallume les cloches de la cité engloutie');
  await page.locator('#b-play').click();
  await expect(page.locator('.title-screen')).toHaveCount(0);
  await expect.poll(() => kev(page, (k) => k.state()?.frame ?? 0)).toBeGreaterThan(30);
  expect(await kev(page, (k) => k.state()?.roomId)).toBe('sanct');
  expect(realErrors(errors)).toEqual([]);
});

test('la boucle tourne à 60 images par seconde de simulation', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  const r = await simRate(page);
  expect(r.effectiveMs, 'temps utile mesuré').toBeGreaterThan(900);
  // ±1 pas de reste dans l'accumulateur à chaque bout de la mesure.
  expect(r.rate).toBeGreaterThan(57);
  expect(r.rate).toBeLessThan(63);
});

/** Remplace requestAnimationFrame par une horloge à `hz` images par seconde. */
function fakeDisplay(hz: number): string {
  return `(() => {
    const period = 1000 / ${hz};
    let next = performance.now();
    window.requestAnimationFrame = (cb) => {
      next = Math.max(next + period, performance.now());
      return setTimeout(() => cb(performance.now()), next - performance.now());
    };
  })();`;
}

for (const hz of [30, 120]) {
  test(`écran à ${hz} Hz : la simulation reste à 60 pas par seconde`, async ({ page }) => {
    await page.addInitScript(fakeDisplay(hz));
    await boot(page);
    await kev(page, (k) => k.start(0, true));
    const r = await simRate(page);
    expect(r.effectiveMs).toBeGreaterThan(900);
    expect(r.rate).toBeGreaterThan(57);
    expect(r.rate).toBeLessThan(63);
  });
}

test('déplacement au clavier ou au tactile', async ({ page, isMobile }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await page.waitForTimeout(300);
  const x0 = await kev(page, (k) => k.state()?.player.x ?? 0);
  // Commande tenue pendant 40 pas de simulation (et non 600 ms d'horloge : une machine chargée en simule moins).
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
    await simSteps(page, 40);
    await page.mouse.up();
  } else {
    await page.keyboard.down('ArrowRight');
    await simSteps(page, 40);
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
