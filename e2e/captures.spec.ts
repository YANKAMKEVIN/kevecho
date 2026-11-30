import { expect, test, type Page } from '@playwright/test';
import { boot, kev } from './kev';

/**
 * Captures de référence des écrans (ordinateur et mobile). Pour qu'elles
 * soient stables d'une machine à l'autre : polices embarquées et attendues,
 * Chromium sans lissage des contours de police (playwright.config.ts),
 * horloge figée (date affichée sur les emplacements), mouvements réduits
 * et animations coupées, canevas animé du jeu caché, souris dans un coin.
 * Changement visuel voulu : `npx playwright test captures --update-snapshots`,
 * puis relire les images de e2e/captures.spec.ts-snapshots/.
 */
const FIXED = new Date('2026-11-28T21:30:00+01:00');

async function ready(page: Page): Promise<void> {
  // Le canevas animé couvre tout l'écran : on le cache (un masque couvrirait aussi l'interface).
  await page.addStyleTag({ content: '#game { visibility: hidden !important; }' });
  await page.mouse.move(1, 1);
  await page.evaluate(() => document.fonts.ready.then(() => undefined));
  // Animations d'entrée finies (un menu qui vient d'apparaître est encore transparent) ; les boucles sans fin sont ignorées.
  await page.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running' || a.effect?.getComputedTiming().iterations === Infinity));
  // Deux images pour que l'interface ait fini de se mettre à jour.
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
}

async function shot(page: Page, name: string): Promise<void> {
  await ready(page);
  await expect(page).toHaveScreenshot(`${name}.png`, {
    animations: 'disabled',
    caret: 'hide',
    scale: 'css',
    maxDiffPixelRatio: 0.01,
  });
}

async function setState(page: Page, fn: string): Promise<void> {
  await page.evaluate(`(() => { const g = window.__kev.state(); ${fn} })()`);
}

test.beforeEach(async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.clock.setFixedTime(FIXED);
});

test('titre, options et emplacements', async ({ page }) => {
  await boot(page);
  await shot(page, 'titre');
  await page.locator('#b-options').click();
  await expect(page.locator('[data-cycle="touch"]')).toBeVisible();
  await shot(page, 'options');
  await page.locator('#b-back').click();
  await kev(page, (k) => {
    k.start(0, true);
    k.grant(['elan', 'agrippe'], ['gardien']);
  });
  await setState(page, 'g.progress.playFrames = 60 * 60 * 47 + 60 * 12;');
  await kev(page, (k) => k.save());
  await page.reload();
  await page.locator('#b-play').click();
  await expect(page.locator('.slots')).toBeVisible();
  await shot(page, 'emplacements');
});

test('pause, boutique et fin', async ({ page }) => {
  await boot(page);
  await kev(page, (k) => k.start(0, true));
  await expect.poll(() => kev(page, (k) => k.state()?.player.onGround)).toBe(true);
  await page.keyboard.press('Escape');
  await expect(page.locator('#b-resume')).toBeVisible();
  await shot(page, 'pause');
  await page.keyboard.press('Escape');
  await setState(page, "g.progress.notes = 240; g.mode = 'shop';");
  await expect(page.locator('.shop-item').first()).toBeVisible();
  await shot(page, 'boutique');
  await page.keyboard.press('Escape');
  await setState(page, "Object.assign(g.progress, { playFrames: 60 * 60 * 95 + 60 * 7, deaths: 12, notes: 431 }); g.mode = 'ending'; g.endingTimer = 151;");
  await expect(page.locator('.panel.ending')).toBeVisible();
  await shot(page, 'fin');
});

test('alerte de sauvegarde impossible', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k.startsWith('kevecho.save')) throw new DOMException('plein', 'QuotaExceededError');
      return orig.call(this, k, v);
    };
  });
  await boot(page);
  await page.locator('#b-play').click();
  await expect(page.locator('.save-alert')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#b-resume')).toBeVisible();
  await shot(page, 'alerte-sauvegarde');
});
