import { describe, expect, it } from 'vitest';
import { PHYS, TILE } from '../src/core/constants';
import type { GameState } from '../src/core/types';
import { geomOf, moveRect, rectHitsHazard, rectHitsSolid, standing, tileAt, type RoomGeom } from '../src/sim/collision';
import { getRoom } from '../src/world/world';
import { isSolidTile, T } from '../src/world/tiles';
import { run, setup, tap } from './helpers';

/** Petite salle de test : `rows` en caractères de carte (# = . ^ C K X G L). */
function geom(rows: string[], opts: Partial<RoomGeom> = {}): RoomGeom {
  const chars: Record<string, number> = { '.': T.Empty, '#': T.Solid, '=': T.OneWay, '^': T.Spike, C: T.Crystal, K: T.Cracked, X: T.Breakable, G: T.Gate, L: T.Lock, '~': T.Water };
  return {
    w: rows[0]?.length ?? 0,
    h: rows.length,
    tiles: rows.flatMap((r) => [...r].map((c) => chars[c] ?? T.Empty)),
    gateOpen: false,
    lockActive: false,
    ...opts,
  };
}

const box = (x: number, y: number, vx = 0, vy = 0) => ({ x, y, w: PHYS.playerW, h: PHYS.playerH, vx, vy });

describe('collisions par tuiles (fonctions pures)', () => {
  const room = geom([
    '#........#',
    '#........#',
    '#........#',
    '#..===...#',
    '#........#',
    '#........#',
    '#.....^^.#',
    '##########',
  ]);

  it('se pose pile sur le sol sans le traverser, même à très grande vitesse', () => {
    for (const vy of [PHYS.maxFall, 15, 40]) {
      const r = box(20, 4 * TILE, 0, vy);
      for (let i = 0; i < 10; i++) moveRect(room, r, true);
      expect(r.y + r.h).toBeLessThanOrEqual(7 * TILE);
      expect(r.y + r.h).toBeGreaterThan(7 * TILE - 0.01);
      expect(rectHitsSolid(room, r)).toBe(false);
      expect(standing(room, r, true)).toBe(true);
    }
  });

  it('bute contre un mur sans le pénétrer, quelle que soit la vitesse', () => {
    for (const vx of [-PHYS.runSpeed, -PHYS.dashSpeed, -30]) {
      const r = box(40, 5 * TILE - PHYS.playerH + 16, vx, 0);
      const res = moveRect(room, r, true);
      for (let i = 0; i < 5; i++) moveRect(room, { ...r, vx }, true);
      expect(res.hitX || r.x >= TILE).toBe(true);
      expect(r.x).toBeGreaterThanOrEqual(TILE);
      expect(rectHitsSolid(room, r)).toBe(false);
    }
  });

  it('heurte le plafond en montant et annule la vitesse verticale', () => {
    const g2 = geom(['##########', '#........#', '#........#', '##########']);
    const r2 = box(20, TILE + 4, 0, -7.8);
    const m = moveRect(g2, r2, true);
    expect(m.ceiling).toBe(true);
    expect(r2.vy).toBe(0);
    expect(r2.y).toBeGreaterThanOrEqual(TILE);
  });

  it('plateforme traversable : porte en descendant, se traverse en montant ou en se laissant tomber', () => {
    // Par-dessus : on se pose.
    const above = box(3 * TILE + 2, 3 * TILE - PHYS.playerH - 2, 0, 4);
    moveRect(room, above, true);
    expect(above.y + above.h).toBeCloseTo(3 * TILE, 1);
    expect(standing(room, above, true)).toBe(true);
    expect(standing(room, above, false)).toBe(false);
    // Par-dessous : on passe.
    const below = box(3 * TILE + 2, 4 * TILE + 2, 0, -8);
    for (let i = 0; i < 4; i++) moveRect(room, below, true);
    expect(below.y).toBeLessThan(3 * TILE);
    // « Bas + saut » : la plateforme ne porte plus.
    const drop = box(3 * TILE + 2, 3 * TILE - PHYS.playerH + 2, 0, 4);
    moveRect(room, drop, false);
    expect(drop.y + drop.h).toBeGreaterThan(3 * TILE + 2);
  });

  it('les pics ne blessent que dans leur moitié basse', () => {
    const top = 6 * TILE;
    expect(rectHitsHazard(room, { x: 6 * TILE + 2, y: top + 4 - PHYS.playerH, w: PHYS.playerW, h: PHYS.playerH })).toBe(false);
    expect(rectHitsHazard(room, { x: 6 * TILE + 2, y: top + 10 - PHYS.playerH, w: PHYS.playerW, h: PHYS.playerH })).toBe(true);
    // Un frôlement latéral est pardonné.
    expect(rectHitsHazard(room, { x: 5 * TILE + 4, y: top + 10 - PHYS.playerH, w: PHYS.playerW, h: PHYS.playerH })).toBe(false);
  });

  it('hors de la salle, un bord muré reste muré et une ouverture reste ouverte', () => {
    const g = geom(['#..#', '#..#', '....', '####']);
    expect(tileAt(g, -1, 0)).toBe(T.Solid);
    expect(tileAt(g, -1, 2)).toBe(T.Empty);
    expect(tileAt(g, 5, 2)).toBe(T.Empty);
    expect(tileAt(g, 1, -3)).toBe(T.Empty);
    expect(tileAt(g, 1, 9)).toBe(T.Solid);
  });

  it('règles de solidité : obstacles, porte du Beffroi, herse d’arène', () => {
    for (const t of [T.Solid, T.Crystal, T.Cracked, T.Breakable]) expect(isSolidTile(t, true, true)).toBe(true);
    for (const t of [T.Empty, T.OneWay, T.Spike, T.Water]) expect(isSolidTile(t, false, true)).toBe(false);
    expect(isSolidTile(T.Gate, false, false)).toBe(true);
    expect(isSolidTile(T.Gate, true, false)).toBe(false);
    expect(isSolidTile(T.Lock, false, false)).toBe(false);
    expect(isSolidTile(T.Lock, false, true)).toBe(true);
  });
});

/** Pose une tuile dans la salle courante. */
function put(g: GameState, tx: number, ty: number, t: number): void {
  g.tiles[ty * getRoom(g.roomId).w + tx] = t;
}
const col = (g: GameState): number => Math.floor((g.player.x + g.player.w / 2) / TILE);

describe('collisions en jeu', () => {
  it('reste contre le mur du Sanctuaire en courant et en ruant dedans', () => {
    const g = setup({ abilities: ['elan'] });
    run(g, 120, { left: true });
    expect(g.player.x).toBeGreaterThanOrEqual(TILE);
    tap(g, { left: true, dash: true }, PHYS.dashFrames + 2);
    expect(g.player.x).toBeGreaterThanOrEqual(TILE);
    expect(rectHitsSolid(geomOf(g), g.player)).toBe(false);
  });

  it('un plafond bas écourte le saut', () => {
    const g = setup();
    const c = col(g);
    for (let x = c - 1; x <= c + 1; x++) put(g, x, 10, T.Solid);
    const y0 = g.player.y;
    let top = y0;
    for (let i = 0; i < 40; i++) {
      run(g, 1, { jump: true });
      top = Math.min(top, g.player.y);
    }
    expect(top).toBeGreaterThanOrEqual(11 * TILE - 0.01);
    expect(g.player.onGround).toBe(true);
    expect(y0 - top).toBeLessThan(2 * TILE); // au lieu de 72 px sans plafond
  });

  it('descend d’une plateforme traversable avec Bas + Saut', () => {
    const g = setup({ room: 'sanct', x: 40 * TILE, feet: 10 * TILE });
    expect(g.player.onGround).toBe(true);
    expect(g.player.y + g.player.h).toBeCloseTo(10 * TILE, 0);
    run(g, 1, { down: true, jump: true });
    run(g, 60, {});
    expect(g.player.onGround).toBe(true);
    expect(g.player.y + g.player.h).toBeCloseTo(14 * TILE, 0);
  });

  it('les pics blessent puis ramènent Lio sur un sol sûr', () => {
    const g = setup();
    const c = col(g);
    const safe = { x: g.player.x, y: g.player.y };
    for (let x = c + 2; x <= c + 4; x++) put(g, x, 13, T.Spike);
    const hp = g.player.hp;
    let hit = false;
    for (let i = 0; i < 60 && !hit; i++) {
      run(g, 1, { right: true });
      hit = g.player.hazardTimer > 0;
    }
    expect(hit).toBe(true);
    expect(g.player.hp).toBe(hp - 1);
    run(g, 30, {});
    expect(Math.abs(g.player.x - safe.x)).toBeLessThan(2 * TILE);
    expect(g.player.y).toBeCloseTo(safe.y, 0);
  });

  it('le Cristal Sourd bloque jusqu’à l’Écho, puis reste brisé', () => {
    const blocked = setup();
    const c = col(blocked);
    for (const y of [12, 13]) put(blocked, c + 2, y, T.Crystal);
    run(blocked, 60, { right: true });
    expect(col(blocked)).toBeLessThan(c + 2);
    tap(blocked, { echo: true }, 5);
    expect(blocked.tiles[13 * getRoom('sanct').w + c + 2]).toBe(T.Crystal);

    const g = setup({ abilities: ['echo'] });
    for (const y of [12, 13]) put(g, c + 2, y, T.Crystal);
    tap(g, { echo: true }, 5);
    const w = getRoom('sanct').w;
    expect(g.tiles[13 * w + c + 2]).toBe(T.Empty);
    expect(g.progress.broken.sanct).toContain(13 * w + c + 2);
    run(g, 60, { right: true });
    expect(col(g)).toBeGreaterThan(c + 2);
  });

  it('le Plongeon fracasse le sol fissuré sur toute sa largeur', () => {
    const g = setup({ abilities: ['plongeon'] });
    const c = col(g);
    const w = getRoom('sanct').w;
    for (let x = c - 2; x <= c + 2; x++) put(g, x, 14, T.Cracked);
    run(g, 2, {});
    expect(g.player.onGround).toBe(true);
    run(g, 10, { jump: true });
    run(g, 1, { down: true, dash: true });
    run(g, 30, { down: true });
    for (let x = c - 2; x <= c + 2; x++) expect(g.tiles[14 * w + x], `tuile ${x}`).toBe(T.Empty);
    expect(g.progress.broken.sanct?.length).toBe(5);
  });

  it('le mur fissuré cède sous le Diapason, sans capacité', () => {
    const g = setup();
    const c = col(g);
    for (const y of [12, 13]) put(g, c + 1, y, T.Breakable);
    run(g, 2, { right: true });
    tap(g, { attack: true }, 25);
    tap(g, { attack: true }, 25);
    const w = getRoom('sanct').w;
    expect(g.tiles[13 * w + c + 1] === T.Empty || g.tiles[12 * w + c + 1] === T.Empty).toBe(true);
  });

  it('la porte du Beffroi ne s’ouvre qu’avec quatre gardiens vaincus', () => {
    const g = setup({ bosses: ['gardien', 'reine', 'leviathan'] });
    expect(geomOf(g).gateOpen).toBe(false);
    g.progress.bosses.fondeur = true;
    expect(geomOf(g).gateOpen).toBe(true);
  });
});
