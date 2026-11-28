import { describe, expect, it } from 'vitest';
import { TILE } from '../src/core/constants';
import { input } from '../src/core/input';
import type { GameState } from '../src/core/types';
import { step } from '../src/sim/game';
import { enemyCells, LURE_COLS, pogoCells } from '../src/world/analysis/enemies';
import { spawnCell, worldGrid } from '../src/world/analysis/grid';
import { Reach } from '../src/world/analysis/reach';
import { startCell } from '../src/world/analysis/progression';
import { setup } from './helpers';

/**
 * Rebond sur les ennemis (coup vers le bas, plongeon). Le modèle de
 * progression le prend en compte avec des zones d'ennemis généreuses ; ces
 * tests vérifient ces zones et confirment avec le vrai moteur le seul
 * raccourci qu'il trouve.
 */
const grid = worldGrid();
const none = { abilities: {}, bosses: {} };
const cellOf = (room: string, ch: string, dx = 0, dy = 0): number => {
  const s = spawnCell(grid, room, ch);
  return (s.y + dy) * grid.w + s.x + dx;
};

describe('zones des ennemis', () => {
  it('le sporelin reste à sa place tant que Lio ne passe pas assez près', () => {
    expect(LURE_COLS.sporelin).toBe(11);
    const e = enemyCells(grid, none);
    const home = cellOf('fon1', 's');
    expect(e[home]).toBe(1);
    expect(e[home - 6]).toBe(0);
    // Lio au bord du gouffre (colonne 12) suffit à le réveiller : il vient jusque dans les pics.
    const touched = new Uint8Array(grid.tiles.length);
    touched[home - 11] = 1;
    const lured = enemyCells(grid, none, touched);
    expect(lured[cellOf('fon1', 's', -15, 1)]).toBe(1);
  });

  it('le luciodard de la Cheminée reste à sa hauteur : pas de rebond au fond du puits', () => {
    const p = pogoCells(grid, none);
    expect(p[cellOf('fon4', 'l', 0, -2)]).toBe(1);
    expect(p[cellOf('fon4', 'l', 0, 15)]).toBe(0);
  });

  it("un boss vaincu ne sert plus d'appui", () => {
    const arena = cellOf('fonB', 'B', -10, 0);
    expect(enemyCells(grid, none)[arena]).toBe(1);
    expect(enemyCells(grid, { abilities: {}, bosses: { reine: true } })[arena]).toBe(0);
  });

  it('le rebond ouvre la Forêt dès le début dans le modèle, et seulement elle', () => {
    const rooms = (pogo?: Uint8Array): Set<string> => {
      const reach = new Reach(grid, { ...none, pogo });
      const home = startCell(grid, reach);
      return new Set([home, ...reach.search(home, { explore: true }).landed].map((c) => grid.roomIds[grid.room[c] ?? -1] ?? '?'));
    };
    const base = rooms();
    const touched = new Uint8Array(grid.tiles.length).fill(1);
    const extra = [...rooms(pogoCells(grid, none, touched))].filter((r) => !base.has(r)).sort();
    expect(extra).toEqual(['fon2', 'fon3', 'fon4', 'fonS']);
  });
});

const sporelin = (g: GameState) => {
  const e = g.enemies.find((q) => q.kind === 'sporelin');
  if (!e) throw new Error('pas de sporelin');
  return e;
};

/** Revient au bord gauche du Gouffre des Spores et s'y pose. */
function backLeft(g: GameState): void {
  for (let f = 0; f < 300 && (g.player.hazardTimer > 0 || !g.player.onGround || g.player.x > 1.5 * TILE); f++) step(g, input({ left: g.player.hazardTimer === 0 }));
  for (let f = 0; f < 30; f++) step(g, input({}));
}

/** Grand saut tardif (après le bord) : Lio passe à moins de 170 px du sporelin, puis tombe dans les pics. */
function lureJump(g: GameState): void {
  let jumped = false;
  for (let f = 0; f < 200 && g.player.hazardTimer === 0; f++) {
    if (g.player.x + g.player.w / 2 >= 124) jumped = true;
    step(g, input({ right: true, jump: jumped }));
  }
}

describe('vrai moteur : raccourci du Gouffre des Spores', () => {
  it("sans ennemi, le gouffre ne se franchit pas sans l'Élan", () => {
    for (let af = 8; af < 50; af += 2) {
      const g = setup({ room: 'fon1', x: 4 * TILE, feet: 14 * TILE });
      g.enemies = [];
      for (let f = 0; f < 150 && g.player.hazardTimer === 0; f++) {
        step(g, input({ right: true, jump: f < 26 || f > af + 4, down: f >= af && f < af + 3, attack: f === af }));
        expect(g.player.onGround && g.player.x > 14 * TILE).toBe(false);
      }
    }
  });

  it('en attirant le sporelin dans les pics (3 cœurs perdus), on rebondit dessus pour passer', () => {
    const g = setup({ room: 'fon1', x: 1.5 * TILE, feet: 14 * TILE });
    for (let i = 0; i < 3; i++) {
      backLeft(g);
      lureJump(g);
    }
    backLeft(g);
    const e = sporelin(g);
    expect(e.x + e.w / 2).toBeLessThan(14 * TILE); // dans le gouffre
    expect(g.player.hp).toBe(2);
    // Attendre 21 images, s'élancer, sauter dès 100 px, frapper vers le bas 22 images plus tard.
    for (let f = 0; f < 21; f++) step(g, input({}));
    let k = -1;
    let crossed = false;
    for (let f = 0; f < 240 && !crossed; f++) {
      if (k < 0 && g.player.x + g.player.w / 2 >= 100) k = 0;
      step(g, input({ right: true, jump: (k >= 0 && k < 20) || k > 25, down: k >= 22 && k < 25, attack: k === 22 }));
      if (k >= 0) k++;
      expect(g.player.hp).toBe(2);
      crossed = g.player.onGround && g.player.x > 14 * TILE;
    }
    expect(crossed).toBe(true);
    expect(g.progress.abilities.elan).toBeFalsy();
  });
});
