import { expect, test, type Page } from '@playwright/test';
import { boot, kev, simSteps } from './kev';

/** Toucher multipoint réel (Chrome DevTools Protocol), comme deux pouces sur l'écran. */
async function touches(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  return async (type: 'touchStart' | 'touchMove' | 'touchEnd', points: { x: number; y: number; id: number }[]) => {
    await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: points.map((p) => ({ x: p.x, y: p.y, id: p.id })) });
  };
}

async function center(page: Page, sel: string): Promise<{ x: number; y: number }> {
  const box = await page.locator(sel).boundingBox();
  if (!box) throw new Error(`${sel} introuvable`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

async function play(page: Page): Promise<void> {
  await boot(page);
  await page.locator('#b-play').tap();
  await expect(page.locator('.title-screen')).toHaveCount(0);
  await expect(page.locator('.stick-zone')).toBeVisible();
  await expect.poll(() => kev(page, (k) => k.state()?.player.onGround)).toBe(true);
}

test('une tape brève sur Saut fait sauter Lio', async ({ page }) => {
  await play(page);
  const y0 = await kev(page, (k) => k.state()?.player.y ?? 0);
  await page.touchscreen.tap(...Object.values(await center(page, '.tb-jump')) as [number, number]);
  await expect.poll(() => kev(page, (k) => (k.state()?.player.y ?? 0)), { timeout: 2000 }).toBeLessThan(y0 - 8);
});

test('deux pouces : joystick vers la droite et saut en même temps', async ({ page }) => {
  await play(page);
  const touch = await touches(page);
  const zone = await page.locator('.stick-zone').boundingBox();
  if (!zone) throw new Error('pas de joystick');
  const s = { x: zone.x + 90, y: zone.y + zone.height - 90, id: 1 };
  const j = { ...(await center(page, '.tb-jump')), id: 2 };
  const x0 = await kev(page, (k) => k.state()?.player.x ?? 0);
  const s0 = await kev(page, (k) => k.loop().steps);
  // Vitesse verticale la plus négative, relevée dans la page à chaque image (un relevé de
  // l'extérieur toutes les 40 ms manquait le saut quand la page gelait sous la charge).
  await page.evaluate(() => {
    const w = window as unknown as { __minVy: number; __kev: { state(): { player: { vy: number } } | null } };
    w.__minVy = 0;
    const tick = (): void => {
      w.__minVy = Math.min(w.__minVy, w.__kev.state()?.player.vy ?? 0);
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
  await touch('touchStart', [s]);
  await touch('touchMove', [{ ...s, x: s.x + 50 }]);
  await touch('touchStart', [{ ...s, x: s.x + 50 }, j]);
  const minVy = (): Promise<number> => page.evaluate(() => (window as unknown as { __minVy: number }).__minVy);
  await expect.poll(minVy, { timeout: 5000 }).toBeLessThan(-3);
  // Joystick tenu au moins 30 pas de simulation (une machine chargée en simule moins en 400 ms).
  const held = await kev(page, (k) => k.loop().steps) - s0;
  if (held < 30) await simSteps(page, 30 - held);
  await touch('touchEnd', [{ ...s, x: s.x + 50 }]);
  await touch('touchEnd', []);
  expect((await kev(page, (k) => k.state()?.player.x ?? 0)) - x0).toBeGreaterThan(30);
});

test('les boutons de capacité apparaissent quand on les obtient', async ({ page }) => {
  await play(page);
  await expect(page.locator('.tb-dash')).toBeHidden();
  await expect(page.locator('.tb-echo')).toBeHidden();
  await kev(page, (k) => k.grant(['elan']));
  await expect(page.locator('.tb-dash')).toBeVisible();
  await expect(page.locator('.tb-echo')).toBeHidden();
  await kev(page, (k) => k.grant(['echo']));
  await expect(page.locator('.tb-echo')).toBeVisible();
});

test('le bouton pause au doigt met le jeu en pause et cache les commandes', async ({ page }) => {
  await play(page);
  await page.locator('[data-menu="pause"]').tap();
  await expect(page.locator('#b-resume')).toBeVisible();
  await expect(page.locator('.stick-zone')).toBeHidden();
  const f = await kev(page, (k) => k.state()?.frame ?? 0);
  await page.waitForTimeout(300);
  expect(await kev(page, (k) => k.state()?.frame ?? 0)).toBe(f);
  await page.locator('#b-resume').tap();
  await expect(page.locator('.stick-zone')).toBeVisible();
});

test('le bouton Carte au doigt ouvre la carte et elle reste ouverte (doigt tenu un instant)', async ({ page }) => {
  await play(page);
  const touch = await touches(page);
  const c = await center(page, '[data-menu="map"]');
  // Un vrai doigt reste posé ~100 ms : plusieurs images passent avant qu'il se lève.
  await touch('touchStart', [{ ...c, id: 1 }]);
  await page.waitForTimeout(150);
  await touch('touchEnd', []);
  await expect.poll(() => kev(page, (k) => k.ui())).toBe('map');
  await page.waitForTimeout(500);
  expect(await kev(page, (k) => k.ui())).toBe('map');
  await page.locator('#b-close').tap();
  await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
});

test('onglet caché : pause automatique, sauvegarde, et la simulation ne court pas', async ({ page }) => {
  await play(page);
  await kev(page, (k) => k.grant(['elan']));
  await page.evaluate(() => {
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await expect(page.locator('#b-resume')).toBeVisible();
  const f = await kev(page, (k) => k.state()?.frame ?? 0);
  await page.waitForTimeout(400);
  expect(await kev(page, (k) => k.state()?.frame ?? 0)).toBe(f);
  const saved = await page.evaluate(() => localStorage.getItem('kevecho.save.0') ?? '');
  expect(saved).toContain('"elan":true');
});

test('la résolution du canevas est plafonnée (devicePixelRatio ≤ 2)', async ({ page }) => {
  await play(page);
  const m = await page.evaluate(() => {
    const c = document.getElementById('game') as HTMLCanvasElement;
    return { cw: c.width, ch: c.height, w: innerWidth, h: innerHeight, dpr: devicePixelRatio };
  });
  expect(m.dpr).toBeGreaterThan(2); // Pixel 7 : 2,625
  expect(m.cw).toBeLessThanOrEqual(m.w * 2 + 1);
  expect(m.ch).toBeLessThanOrEqual(m.h * 2 + 1);
  expect(m.cw).toBeGreaterThanOrEqual(m.w);
});

test('les commandes tactiles se cachent pendant un dialogue', async ({ page }) => {
  await play(page);
  await kev(page, (k) => k.teleport('sanct', 19 * 16 + 8, 14 * 16));
  await page.waitForTimeout(200);
  await kev(page, (k) => k.press([{ up: true }, {}]));
  await expect(page.locator('.dialog')).toBeVisible();
  await expect(page.locator('.stick-zone')).toBeHidden();
});

/**
 * Plus petite dimension des éléments visibles de `sel`, mesurée une fois les animations
 * d'entrée terminées : pendant `rise` (translateY), getBoundingClientRect passe par une
 * matrice flottante et une cible de 24 px peut ressortir à 23,99998 px.
 */
async function smallest(page: Page, sel: string): Promise<number> {
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  return page.evaluate((s) => {
    let min = Infinity;
    for (const el of Array.from(document.querySelectorAll<HTMLElement>(s))) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) min = Math.min(min, r.width, r.height);
    }
    return min;
  }, sel);
}

test('les cibles tactiles font au moins 44 px (jeu, pause, options, boutique)', async ({ page }) => {
  await play(page);
  expect(await smallest(page, '.tb, .tb-small')).toBeGreaterThanOrEqual(44);
  await page.locator('[data-menu="pause"]').tap();
  await expect(page.locator('#b-resume')).toBeVisible();
  expect(await smallest(page, '.screen .btn')).toBeGreaterThanOrEqual(44);
  await page.locator('#b-options').tap();
  await expect(page.locator('[data-cycle="touch"]')).toBeVisible();
  expect(await smallest(page, '.screen .btn, .toggle')).toBeGreaterThanOrEqual(24);
  expect(await smallest(page, '.screen .btn')).toBeGreaterThanOrEqual(44);
  await page.locator('[data-cycle="quality"]').tap();
  await expect(page.locator('[data-cycle="quality"]')).toHaveAttribute('aria-label', 'Qualité graphique : Haute');
  await page.locator('#b-back').tap();
  await page.locator('#b-resume').tap();
  await page.evaluate(() => {
    const g = (window as unknown as { __kev: { state(): { mode: string; progress: { notes: number } } } }).__kev.state();
    g.progress.notes = 999;
    g.mode = 'shop';
  });
  await expect(page.locator('.shop-item').first()).toBeVisible();
  expect(await smallest(page, '.shop-item button, #b-close')).toBeGreaterThanOrEqual(44);
  await page.locator('[data-buy]').first().tap();
  await expect.poll(() => page.evaluate(() => Object.keys((window as unknown as { __kev: { state(): { progress: { shop: object } } } }).__kev.state().progress.shop).length)).toBe(1);
  await page.locator('#b-close').tap();
  await expect(page.locator('.shop-item')).toHaveCount(0);
  await expect(page.locator('.stick-zone')).toBeVisible();
});
