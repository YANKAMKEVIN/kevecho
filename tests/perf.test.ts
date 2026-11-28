import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeReplay, playReplay } from '../src/bot/replay';
import { newGame } from '../src/sim/game';
import { TILE, VIEW_H, VIEW_W } from '../src/core/constants';
import { input } from '../src/core/input';
import { step } from '../src/sim/game';
import { layerScale, MAX_LAYER_PIXELS, visibleTileRange } from '../src/render/view';
import { Controls } from '../src/ui/controls';
import { allRooms, getRoom } from '../src/world/world';
import { setup } from './helpers';

describe('perf mobile : culling des tuiles', () => {
  it('ne dessine que les tuiles à l’écran, quelle que soit la taille de la salle', () => {
    const big = { w: 60, h: 34 };
    const r = visibleTileRange(400, 200, VIEW_W, VIEW_H, big.w, big.h);
    expect(r.x0).toBe(Math.floor(400 / TILE) - 1);
    expect(r.x1 - r.x0 + 1).toBeLessThanOrEqual(VIEW_W / TILE + 4) // écran + tuile entamée + marges;
    expect(r.y1 - r.y0 + 1).toBeLessThanOrEqual(VIEW_H / TILE + 4);
    expect((r.x1 - r.x0 + 1) * (r.y1 - r.y0 + 1)).toBeLessThan(big.w * big.h / 2);
  });

  it('reste dans la salle aux bords et quand la caméra centre une petite salle', () => {
    const r = visibleTileRange(-40, -20, VIEW_W, VIEW_H, 30, 17);
    expect(r).toEqual({ x0: 0, x1: 29, y0: 0, y1: 16 });
    const end = visibleTileRange(60 * TILE - VIEW_W, 0, VIEW_W, VIEW_H, 60, 17);
    expect(end.x1).toBe(59);
  });

  it('réutilise l’objet résultat (aucune allocation par image)', () => {
    const out = { x0: 0, x1: 0, y0: 0, y1: 0 };
    expect(visibleTileRange(0, 0, VIEW_W, VIEW_H, 30, 17, 1, out)).toBe(out);
  });
});

describe('perf mobile : couche de tuiles pré-rendue', () => {
  it('suit l’écran, plafonnée à ×3 et réduite par la qualité', () => {
    expect(layerScale(2, 1, 480, 272)).toBe(2);
    expect(layerScale(5, 1, 480, 272)).toBe(3);
    expect(layerScale(2, 0.6, 480, 272)).toBeCloseTo(1.2);
  });

  it('chaque salle du monde tient dans le budget mémoire, même sur un grand écran', () => {
    for (const def of allRooms()) {
      const r = getRoom(def.id);
      const s = layerScale(4, 1, r.w * TILE, r.h * TILE);
      expect(Math.ceil(r.w * TILE * s) * Math.ceil(r.h * TILE * s), def.id).toBeLessThanOrEqual(MAX_LAYER_PIXELS * 1.01);
    }
  });
});

describe('perf mobile : boucle sans allocation inutile', () => {
  it('la simulation réutilise ses tableaux d’une image à l’autre', () => {
    const g = setup();
    const events = g.events;
    const prev = g.prevInput;
    for (let i = 0; i < 600; i++) step(g, input({ right: i % 40 < 20, left: i % 40 >= 20, jump: i % 30 === 0, attack: i % 17 === 0 }));
    expect(g.events).toBe(events);
    expect(g.prevInput).toBe(prev);
  });

  it('la lecture des commandes réutilise son tampon', () => {
    const c = new Controls();
    expect(c.read()).toBe(c.read());
  });
});

/** Fausse fenêtre : suffit pour brancher le clavier. */
function fakeWindow(): EventTarget & { key(type: 'keydown' | 'keyup', code: string): void } {
  const t = new EventTarget() as EventTarget & { key(type: 'keydown' | 'keyup', code: string): void };
  t.key = (type, code) => t.dispatchEvent(Object.assign(new Event(type), { code }));
  return t;
}

describe('commandes : appuis brefs', () => {
  it('une touche enfoncée puis relâchée entre deux images compte pour une image', () => {
    const c = new Controls();
    const w = fakeWindow();
    c.attach(w as unknown as Window);
    w.key('keydown', 'Space');
    w.key('keyup', 'Space');
    expect(c.read().jump).toBe(true);
    expect(c.read().jump).toBe(false);
  });

  it('une touche maintenue reste active, et se relâche', () => {
    const c = new Controls();
    const w = fakeWindow();
    c.attach(w as unknown as Window);
    w.key('keydown', 'ArrowRight');
    expect(c.read().right).toBe(true);
    expect(c.read().right).toBe(true);
    w.key('keyup', 'ArrowRight');
    expect(c.read().right).toBe(false);
  });
});

describe('perf : coût de la simulation', () => {
  it('la partie complète rejouée coûte moins de 0,25 ms par pas (budget : 16,7 ms par image)', () => {
    const replay = decodeReplay(readFileSync(new URL('./bot/partie-complete.replay', import.meta.url), 'utf8'));
    const g = newGame(replay.seed);
    const t0 = performance.now();
    const r = playReplay(g, replay);
    const perStep = (performance.now() - t0) / r.frames;
    console.log(`simulation : ${(perStep * 1000).toFixed(1)} µs par pas sur ${r.frames} pas`);
    expect(r.finished).toBe(true);
    // Mesuré vers 6 µs ; un seuil large garde le test stable sur une machine chargée.
    expect(perStep).toBeLessThan(0.25);
  });
});
