import { describe, expect, it } from 'vitest';
import { CELL_H, CELL_W } from '../src/core/constants';
import { allRooms, getRoom, roomAtCell } from '../src/world/world';
import { T } from '../src/world/tiles';

const rooms = allRooms();

function edgeOpen(id: string, side: 'L' | 'R' | 'T' | 'B', i: number): boolean {
  const r = getRoom(id);
  const idx = side === 'L' ? i * r.w : side === 'R' ? i * r.w + r.w - 1 : side === 'T' ? i : (r.h - 1) * r.w + i;
  const t = r.tiles[idx];
  return t !== T.Solid;
}

describe('monde de Résonance', () => {
  it('a des identifiants uniques et des cartes aux bonnes dimensions', () => {
    const ids = new Set(rooms.map((r) => r.id));
    expect(ids.size).toBe(rooms.length);
    for (const def of rooms) {
      const r = getRoom(def.id);
      expect(r.w).toBe(def.cw * CELL_W);
      expect(r.h).toBe(def.ch * CELL_H);
    }
  });

  it("n'a aucune salle qui se chevauche", () => {
    const seen = new Map<string, string>();
    for (const r of rooms) {
      for (let x = r.gx; x < r.gx + r.cw; x++) {
        for (let y = r.gy; y < r.gy + r.ch; y++) {
          const k = `${x},${y}`;
          expect(seen.get(k), `${r.id} chevauche ${seen.get(k)} en ${k}`).toBeUndefined();
          seen.set(k, r.id);
        }
      }
    }
  });

  it('relie chaque ouverture de bord à une ouverture identique de la salle voisine', () => {
    for (const def of rooms) {
      const r = getRoom(def.id);
      const ox = def.gx * CELL_W;
      const oy = def.gy * CELL_H;
      const check = (side: 'L' | 'R' | 'T' | 'B', i: number): void => {
        if (!edgeOpen(def.id, side, i)) return;
        const gx = side === 'L' ? ox - 1 : side === 'R' ? ox + r.w : ox + i;
        const gy = side === 'T' ? oy - 1 : side === 'B' ? oy + r.h : oy + i;
        const n = roomAtCell(Math.floor(gx / CELL_W), Math.floor(gy / CELL_H));
        expect(n, `${def.id} : ouverture ${side}${i} sans voisin`).toBeDefined();
        if (!n) return;
        const nr = getRoom(n.id);
        const lx = gx - n.gx * CELL_W;
        const ly = gy - n.gy * CELL_H;
        const t = nr.tiles[ly * nr.w + lx];
        expect(t, `${def.id} ${side}${i} -> ${n.id} (${lx},${ly}) est muré`).not.toBe(T.Solid);
      };
      for (let y = 0; y < r.h; y++) {
        check('L', y);
        check('R', y);
      }
      for (let x = 0; x < r.w; x++) {
        check('T', x);
        check('B', x);
      }
    }
  });

  it('place les entités indispensables', () => {
    for (const def of rooms) {
      const r = getRoom(def.id);
      const chars = r.spawns.map((s) => s.ch);
      if (def.boss) expect(chars, def.id).toContain('B');
      if (def.relic) expect(chars, def.id).toContain('R');
      expect(chars.filter((c) => c === 'N').length, def.id).toBe(def.npcs?.length ?? 0);
    }
    expect(getRoom('sanct').spawns.some((s) => s.ch === '@')).toBe(true);
    expect(getRoom('befB').spawns.some((s) => s.ch === 'E')).toBe(true);
  });

  it('compte cinq boss, deux reliques posées et cinq fragments', () => {
    expect(rooms.filter((r) => r.boss).map((r) => r.boss).sort()).toEqual(['fondeur', 'gardien', 'leviathan', 'reine', 'sourdine']);
    expect(rooms.filter((r) => r.relic).map((r) => r.relic).sort()).toEqual(['agrippe', 'envol']);
    const frags = rooms.flatMap((r) => getRoom(r.id).spawns.filter((s) => s.ch === 'H'));
    expect(frags.length).toBe(5);
  });

  it('a au moins une cloche de repos par zone', () => {
    for (const zone of ['sanctuaire', 'ambre', 'fonge', 'aqueduc', 'fonderie']) {
      const bells = rooms.filter((r) => r.zone === zone).flatMap((r) => getRoom(r.id).spawns.filter((s) => s.ch === 'S'));
      expect(bells.length, zone).toBeGreaterThan(0);
    }
  });
});
