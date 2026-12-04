import { expect, test, type Page } from '@playwright/test';
import { boot, kev } from './kev';

/** Lit l'état brut du jeu (champs absents de l'interface Kev). */
async function raw<T>(page: Page, fn: string): Promise<T> {
  return page.evaluate(`(() => { const g = window.__kev.state(); ${fn} })()`) as Promise<T>;
}

const focused = (page: Page): Promise<string> =>
  page.evaluate(() => {
    const a = document.activeElement as HTMLElement | null;
    return a?.id || a?.dataset.set || a?.dataset.cycle || a?.dataset.buy || a?.dataset.slot || a?.tagName || '';
  });

/** Lio au sol et immobile verticalement pendant `ms` : aucun saut parasite. */
async function staysGrounded(page: Page, ms = 500): Promise<void> {
  await expect.poll(() => kev(page, (k) => k.state()?.player.onGround), { timeout: 3000 }).toBe(true);
  const y0 = await kev(page, (k) => k.state()?.player.y ?? 0);
  let minY = y0;
  const end = Date.now() + ms;
  while (Date.now() < end) {
    minY = Math.min(minY, await kev(page, (k) => k.state()?.player.y ?? 0));
    await page.waitForTimeout(40);
  }
  expect(y0 - minY).toBeLessThan(2);
}

/** Manette simulée (navigator.getGamepads), boutons au format « standard ». */
async function fakePad(page: Page): Promise<void> {
  await page.addInitScript(() => {
    const pad = {
      id: 'manette de test', index: 0, connected: true, mapping: 'standard', timestamp: 0,
      axes: [0, 0, 0, 0],
      buttons: Array.from({ length: 17 }, () => ({ pressed: false, touched: false, value: 0 })),
    };
    (window as unknown as { __pad: typeof pad }).__pad = pad;
    Object.defineProperty(navigator, 'getGamepads', { value: () => [pad, null, null, null] });
  });
}

async function padSet(page: Page, i: number, down: boolean): Promise<void> {
  await page.evaluate(([b, d]) => {
    const btn = (window as unknown as { __pad: { buttons: { pressed: boolean; value: number }[] } }).__pad.buttons[b as number];
    if (btn) {
      btn.pressed = d as boolean;
      btn.value = d ? 1 : 0;
    }
  }, [i, down]);
}

/** Appui bref (plusieurs images), puis relâchement. */
async function padTap(page: Page, i: number): Promise<void> {
  await padSet(page, i, true);
  await page.waitForTimeout(120);
  await padSet(page, i, false);
  await page.waitForTimeout(120);
}

const PAD = { a: 0, b: 1, select: 8, start: 9, up: 12, down: 13 };

async function playing(page: Page): Promise<void> {
  await kev(page, (k) => k.start(0, true));
  await expect.poll(() => kev(page, (k) => k.state()?.player.onGround)).toBe(true);
}

async function openShop(page: Page): Promise<void> {
  await raw(page, "g.progress.notes = 999; g.mode = 'shop';");
  await expect(page.locator('.shop-item').first()).toBeVisible();
  await expect.poll(() => focused(page)).toBe('b-close');
}

test.describe('clavier', () => {
  test('les flèches et Tab parcourent le menu titre sans en sortir', async ({ page }) => {
    await boot(page);
    await expect.poll(() => focused(page)).toBe('b-play');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('b-options');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('b-play');
    await page.keyboard.press('Tab');
    expect(await focused(page)).toBe('b-options');
    await page.keyboard.press('Shift+Tab');
    expect(await focused(page)).toBe('b-play');
    await page.keyboard.press('ArrowUp');
    expect(await focused(page)).toBe('b-options');
    expect(await kev(page, (k) => k.ui())).toBe('title');
  });

  test('Espace valide un bouton du menu et ne fait pas sauter Lio au départ', async ({ page }) => {
    await boot(page);
    await expect.poll(() => focused(page)).toBe('b-play');
    await page.keyboard.press('Space');
    await expect(page.locator('.title-screen')).toHaveCount(0);
    await staysGrounded(page);
  });

  test('Échap revient au titre depuis les options et les emplacements', async ({ page }) => {
    await boot(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('input[data-set="music"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#b-options')).toBeVisible();
    // Avec une partie enregistrée : Emplacements, puis Échap.
    await playing(page);
    await kev(page, (k) => k.save());
    await page.reload();
    await expect.poll(() => focused(page)).toBe('b-continue');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('.slots')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#b-continue')).toBeVisible();
  });

  test('un emplacement existant se charge à Entrée, sans viser « Effacer »', async ({ page }) => {
    await boot(page);
    await playing(page);
    await kev(page, (k) => {
      k.grant(['elan']);
      k.save();
    });
    await page.reload();
    await expect.poll(() => focused(page)).toBe('b-continue');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('.slots')).toBeVisible();
    // Le premier élément ciblé est la ligne de l'emplacement 1, pas son bouton « Effacer ».
    expect(await focused(page)).toBe('0');
    await page.keyboard.press('Enter');
    await expect(page.locator('.slots')).toHaveCount(0);
    await expect.poll(() => kev(page, (k) => !!k.state()?.progress.abilities.elan)).toBe(true);
  });

  test('Entrée maintenue ne confirme pas l\'effacement d\'un emplacement', async ({ page }) => {
    await boot(page);
    await playing(page);
    await kev(page, (k) => k.save());
    await page.reload();
    await expect.poll(() => focused(page)).toBe('b-continue');
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await page.keyboard.press('Tab');
    await expect.poll(() => page.evaluate(() => (document.activeElement as HTMLElement).dataset.del)).toBe('0');
    await page.keyboard.down('Enter');
    for (let i = 0; i < 4; i++) await page.keyboard.down('Enter'); // répétition automatique
    await page.keyboard.up('Enter');
    await expect(page.locator('[data-del="0"]')).toHaveText('Sûr ?');
    expect(await page.evaluate(() => localStorage.getItem('kevecho.save.0'))).not.toBeNull();
  });

  test('pause : Échap ferme les options puis reprend ; Espace sur Reprendre ne fait pas sauter', async ({ page }) => {
    await boot(page);
    await playing(page);
    await page.keyboard.press('Escape');
    await expect(page.locator('#b-resume')).toBeFocused();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('b-options');
    await page.keyboard.press('Enter');
    await expect(page.locator('input[data-set="music"]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('#b-resume')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
    // P ouvre et ferme aussi la pause.
    await page.keyboard.press('KeyP');
    await expect(page.locator('#b-resume')).toBeFocused();
    await page.keyboard.press('Space');
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
    await staysGrounded(page);
  });

  test('titre avec une partie : Reprendre l\'écho, puis les boutons discrets, dans l\'ordre des flèches', async ({ page }) => {
    await boot(page);
    await playing(page);
    await kev(page, (k) => k.save());
    await page.reload();
    await expect.poll(() => focused(page)).toBe('b-continue');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('b-play');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('b-options');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('b-continue');
  });

  test('premier geste guidé au clavier : la consigne s\'efface après un pas et un saut', async ({ page }) => {
    await boot(page);
    await page.keyboard.press('Enter');
    const label = page.locator('.coach-label');
    await expect(label).toHaveText('← → pour marcher');
    await expect(page.getByTestId('main-guide')).toBeHidden();
    await page.keyboard.down('ArrowRight');
    await expect(label).toHaveText('Espace pour sauter');
    await page.keyboard.up('ArrowRight');
    await page.keyboard.press('Space');
    await expect(page.locator('#coach')).toBeHidden();
    await expect.poll(() => raw<boolean>(page, 'return g.progress.tutorialDone;')).toBe(true);
  });

  test('fin : « Retour au titre » a la main et répond à Entrée', async ({ page }) => {
    await boot(page);
    await playing(page);
    await raw(page, "g.mode = 'ending'; g.endingTimer = 151;");
    await expect.poll(() => focused(page)).toBe('b-title');
    await page.keyboard.press('Enter');
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('title');
  });

  test('Échap frappé aussitôt après « Jouer » ouvre bien la pause', async ({ page }) => {
    await boot(page);
    // Clic et touche dans la même tâche : la boucle n'a pas encore vu la fermeture de l'écran titre.
    await page.evaluate(() => {
      (document.getElementById('b-play') as HTMLButtonElement).click();
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'Escape', key: 'Escape' }));
    });
    await expect(page.locator('#b-resume')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
  });

  test('carte : M ou Tab l\'ouvrent et la ferment', async ({ page }) => {
    await boot(page);
    await playing(page);
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map-screen')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.locator('.map-screen')).toHaveCount(0);
    await page.keyboard.press('Tab');
    await expect(page.locator('.map-screen')).toBeVisible();
    await page.keyboard.press('KeyM');
    await expect(page.locator('.map-screen')).toHaveCount(0);
  });

  test('options : curseur, choix à valeurs et case à cocher au clavier', async ({ page }) => {
    await boot(page);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect.poll(() => focused(page)).toBe('music');
    const before = Number(await page.locator('input[data-set="music"]').inputValue());
    await page.keyboard.press('ArrowRight');
    expect(Number(await page.locator('input[data-set="music"]').inputValue())).toBeGreaterThan(before);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('vibrate');
    await page.keyboard.press('Space');
    await expect(page.locator('input[data-set="vibrate"]')).not.toBeChecked();
    await page.keyboard.press('Enter');
    await expect(page.locator('input[data-set="vibrate"]')).toBeChecked();
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('ArrowDown');
    expect(await focused(page)).toBe('touch');
    await page.keyboard.press('ArrowRight');
    await expect(page.locator('[data-cycle="touch"]')).toHaveAttribute('aria-label', 'Contrôles tactiles : Toujours');
    await page.keyboard.press('Enter');
    await expect(page.locator('[data-cycle="touch"]')).toHaveAttribute('aria-label', 'Contrôles tactiles : Jamais');
    await page.keyboard.press('ArrowLeft');
    const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('kevecho.settings') ?? '{}'));
    expect(saved.touch).toBe('on');
    expect(saved.vibrate).toBe(true);
    expect(saved.music).toBeGreaterThan(before);
  });

  test('boutique : on choisit un article aux flèches, Entrée l\'achète, Échap fait partir', async ({ page }) => {
    await boot(page);
    await playing(page);
    await openShop(page);
    await page.keyboard.press('ArrowDown');
    const id = await focused(page);
    expect(id).not.toBe('b-close');
    await page.keyboard.press('Enter');
    await expect.poll(() => raw<boolean>(page, `return !!g.progress.shop['${id}'];`)).toBe(true);
    expect(await raw<string>(page, 'return g.mode;')).toBe('shop');
    // La boutique redessinée garde un élément ciblé.
    await expect.poll(() => focused(page)).not.toBe('BODY');
    await page.keyboard.press('Escape');
    await expect(page.locator('.shop-item')).toHaveCount(0);
    expect(await raw<string>(page, 'return g.mode;')).toBe('play');
    await staysGrounded(page);
  });
});

test.describe('manette', () => {
  test('la croix et A naviguent le titre ; A ne fait pas sauter Lio au départ', async ({ page }) => {
    await fakePad(page);
    await boot(page);
    await expect.poll(() => focused(page)).toBe('b-play');
    await padTap(page, PAD.down);
    expect(await focused(page)).toBe('b-options');
    await padTap(page, PAD.up);
    expect(await focused(page)).toBe('b-play');
    await padSet(page, PAD.a, true);
    await expect(page.locator('.title-screen')).toHaveCount(0);
    // A encore enfoncé après le départ : il ne compte pas comme un saut.
    await staysGrounded(page, 400);
    await padSet(page, PAD.a, false);
    await staysGrounded(page, 300);
  });

  test('Start ouvre et ferme la pause, B reprend, A sur Reprendre ne fait pas sauter', async ({ page }) => {
    await fakePad(page);
    await boot(page);
    await playing(page);
    await padTap(page, PAD.start);
    await expect(page.locator('#b-resume')).toBeVisible();
    await padTap(page, PAD.start);
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
    await padTap(page, PAD.start);
    await expect(page.locator('#b-resume')).toBeVisible();
    await padTap(page, PAD.b);
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
    await padTap(page, PAD.start);
    await expect(page.locator('#b-resume')).toBeFocused();
    await padSet(page, PAD.a, true);
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
    await staysGrounded(page, 400);
    await padSet(page, PAD.a, false);
  });

  test('pause → options → B revient à la pause ; Select ouvre la carte, B la ferme', async ({ page }) => {
    await fakePad(page);
    await boot(page);
    await playing(page);
    await padTap(page, PAD.start);
    await padTap(page, PAD.down);
    await padTap(page, PAD.down);
    expect(await focused(page)).toBe('b-options');
    await padTap(page, PAD.a);
    await expect(page.locator('input[data-set="music"]')).toBeVisible();
    await padTap(page, PAD.b);
    await expect(page.locator('#b-resume')).toBeVisible();
    await padTap(page, PAD.b);
    await expect.poll(() => kev(page, (k) => k.ui())).toBe('none');
    await padTap(page, PAD.select);
    await expect(page.locator('.map-screen')).toBeVisible();
    await padTap(page, PAD.b);
    await expect(page.locator('.map-screen')).toHaveCount(0);
  });

  test('boutique : A achète sans faire partir, B fait partir', async ({ page }) => {
    await fakePad(page);
    await boot(page);
    await playing(page);
    await openShop(page);
    await padTap(page, PAD.down);
    const id = await focused(page);
    expect(id).not.toBe('b-close');
    await padTap(page, PAD.a);
    await expect.poll(() => raw<boolean>(page, `return !!g.progress.shop['${id}'];`)).toBe(true);
    expect(await raw<string>(page, 'return g.mode;')).toBe('shop');
    await padTap(page, PAD.b);
    await expect(page.locator('.shop-item')).toHaveCount(0);
    expect(await raw<string>(page, 'return g.mode;')).toBe('play');
  });
});

test('sauvegarde impossible : un bandeau prévient, puis disparaît quand elle réussit', async ({ page }) => {
  await page.addInitScript(() => {
    const orig = Storage.prototype.setItem;
    Storage.prototype.setItem = function (k: string, v: string) {
      if (k.startsWith('kevecho.save') && !(window as unknown as { __allowSave?: boolean }).__allowSave) throw new DOMException('plein', 'QuotaExceededError');
      return orig.call(this, k, v);
    };
  });
  await boot(page);
  await page.locator('#b-play').click();
  await expect(page.locator('.save-alert')).toBeVisible();
  await expect(page.locator('.save-alert')).toContainText('Sauvegarde impossible');
  await page.evaluate(() => {
    (window as unknown as { __allowSave: boolean }).__allowSave = true;
  });
  await kev(page, (k) => k.save());
  await expect(page.locator('.save-alert')).toHaveCount(0);
});
