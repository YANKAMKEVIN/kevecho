import { afterEach, describe, expect, it, vi } from 'vitest';
import { Controls } from '../src/ui/controls';
import { PadReader } from '../src/ui/gamepad';

/** Manette factice au format « standard » (17 boutons, 4 axes). */
function fakePad() {
  const pad = { axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, () => ({ pressed: false, value: 0 })) };
  vi.stubGlobal('navigator', { getGamepads: () => [null, pad] });
  const set = (i: number, down: boolean): void => {
    const b = pad.buttons[i];
    if (b) b.pressed = down;
  };
  return { pad, set };
}

/** Fenêtre minimale : on lui envoie des événements clavier. */
function fakeWindow() {
  const target = new EventTarget();
  const key = (type: 'keydown' | 'keyup', code: string, repeat = false) => {
    const e = new Event(type, { cancelable: true });
    Object.assign(e, { code, repeat, shiftKey: false });
    target.dispatchEvent(e);
    return e;
  };
  return { win: target as unknown as Window, key };
}

afterEach(() => vi.unstubAllGlobals());

describe('manette', () => {
  it('lit la première manette branchée, croix, stick et boutons', () => {
    const { pad, set } = fakePad();
    const r = new PadReader();
    const out = { left: false, right: false, up: false, down: false, jump: false, attack: false, dash: false, echo: false, heal: false };
    set(0, true);
    pad.axes[0] = -0.9;
    expect(r.applyTo(out)).toBe(true);
    expect(out.jump && out.left && !out.right).toBe(true);
  });

  it('fronts montants pour les menus : un appui maintenu ne compte qu\'une fois', () => {
    const { set } = fakePad();
    const r = new PadReader();
    set(9, true);
    expect(r.poll().start).toBe(true);
    expect(r.poll().start).toBe(false);
    set(9, false);
    r.poll();
    set(9, true);
    expect(r.poll().start).toBe(true);
    set(13, true);
    expect(r.poll().down).toBe(true);
    expect(r.poll().down).toBe(false);
  });

  it('le stick donne aussi des fronts de direction', () => {
    const { pad } = fakePad();
    const r = new PadReader();
    pad.axes[1] = -0.8;
    expect(r.poll().up).toBe(true);
    pad.axes[1] = -0.9;
    expect(r.poll().up).toBe(false);
    pad.axes[1] = 0;
    r.poll();
    pad.axes[1] = 0.8;
    expect(r.poll().down).toBe(true);
  });

  it('un bouton absorbé ne compte pour le jeu qu\'après relâchement', () => {
    const { set } = fakePad();
    const r = new PadReader();
    const out = { left: false, right: false, up: false, down: false, jump: false, attack: false, dash: false, echo: false, heal: false };
    set(0, true);
    r.absorb();
    r.applyTo(out);
    expect(out.jump).toBe(false);
    set(0, false);
    r.applyTo(out);
    set(0, true);
    r.applyTo(out);
    expect(out.jump).toBe(true);
  });

  it('sans manette : rien n\'est enfoncé et l\'objet des fronts est réutilisé', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [null, null] });
    const r = new PadReader();
    const a = r.poll();
    expect(r.poll()).toBe(a);
    expect(Object.values(a).some(Boolean)).toBe(false);
  });
});

describe('commandes et menus', () => {
  it('en jeu, les touches pilotent Lio ; Échap et P demandent la pause, M et Tab la carte', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const c = new Controls();
    const { win, key } = fakeWindow();
    c.attach(win);
    expect(key('keydown', 'Space').defaultPrevented).toBe(true);
    expect(c.read().jump).toBe(true);
    key('keydown', 'Escape');
    key('keydown', 'KeyM');
    const m = c.takeMenu();
    expect(m).toEqual({ pause: true, map: true });
    expect(c.takeMenu()).toBe(m);
    expect(m).toEqual({ pause: false, map: false });
  });

  it('menu ouvert : le clavier va au menu, jamais au jeu, et Espace n\'est pas bloquée', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const c = new Controls();
    const { win, key } = fakeWindow();
    c.attach(win);
    const seen: string[] = [];
    c.menuKey = (e) => seen.push(e.code);
    c.setMenuOpen(true);
    expect(key('keydown', 'Space').defaultPrevented).toBe(false);
    key('keydown', 'Escape');
    expect(seen).toEqual(['Space', 'Escape']);
    expect(c.read().jump).toBe(false);
    expect(c.takeMenu().pause).toBe(false);
    // Fermeture du menu avec Espace encore enfoncée : la répétition ne fait pas sauter.
    c.setMenuOpen(false);
    key('keydown', 'Space', true);
    expect(c.read().jump).toBe(false);
    key('keyup', 'Space');
    key('keydown', 'Space');
    expect(c.read().jump).toBe(true);
  });

  it('touches tenues avant l\'ouverture d\'un menu : oubliées pendant le menu', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const c = new Controls();
    const { win, key } = fakeWindow();
    c.attach(win);
    key('keydown', 'ArrowRight');
    c.setMenuOpen(true);
    expect(c.read().right).toBe(false);
  });

  it('menu fermé ou ouvert par un clic avant l\'image suivante : la touche suivante va au bon destinataire', () => {
    vi.stubGlobal('navigator', { getGamepads: () => [] });
    const c = new Controls();
    const { win, key } = fakeWindow();
    c.attach(win);
    const seen: string[] = [];
    c.menuKey = (e) => seen.push(e.code);
    let menu = true;
    c.menuActive = () => menu;
    c.setMenuOpen(true);
    // Clic sur « Jouer » : l'écran titre disparaît, la boucle ne l'a pas encore vu.
    menu = false;
    key('keydown', 'Escape');
    expect(seen).toEqual([]);
    expect(c.takeMenu().pause).toBe(true);
    // Pause ouverte hors de la boucle (bouton retour, onglet caché) : Espace va au menu, pas au saut.
    menu = true;
    key('keydown', 'Space');
    expect(seen).toEqual(['Space']);
    expect(c.read().jump).toBe(false);
  });

  it('menu ouvert (boutique) : la manette ne fait rien en jeu ; à la fermeture, A tenu est absorbé', () => {
    const { set } = fakePad();
    const c = new Controls();
    c.setMenuOpen(true);
    set(0, true);
    expect(c.read().jump).toBe(false);
    c.setMenuOpen(false);
    expect(c.read().jump).toBe(false);
    set(0, false);
    c.read();
    set(0, true);
    expect(c.read().jump).toBe(true);
  });
});
