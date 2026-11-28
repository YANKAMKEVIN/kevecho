import { CELL_H, CELL_W } from '../../core/constants';
import type { AbilityId, BossId } from '../../core/types';
import { T } from '../tiles';
import { allRooms, getRoom } from '../world';

/**
 * Grille globale du monde (toutes les salles assemblées, en tuiles) pour
 * l'analyse de progression. Les cases hors salle sont de la roche.
 */
export interface WorldGrid {
  w: number;
  h: number;
  /** Décalage : tuile globale (X, Y) = (gx * CELL_W + x - ox, gy * CELL_H + y - oy). */
  ox: number;
  oy: number;
  tiles: Int8Array; // -1 = hors salle
  room: Int16Array; // index dans allRooms(), -1 = hors salle
  roomIds: string[];
}

let cached: WorldGrid | null = null;

export function worldGrid(): WorldGrid {
  if (cached) return cached;
  const rooms = allRooms();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rooms) {
    minX = Math.min(minX, r.gx * CELL_W);
    minY = Math.min(minY, r.gy * CELL_H);
    maxX = Math.max(maxX, (r.gx + r.cw) * CELL_W);
    maxY = Math.max(maxY, (r.gy + r.ch) * CELL_H);
  }
  // Une marge de roche autour du monde évite les tests de bornes.
  const ox = minX - 2;
  const oy = minY - 2;
  const w = maxX - minX + 4;
  const h = maxY - minY + 4;
  const tiles = new Int8Array(w * h).fill(-1);
  const room = new Int16Array(w * h).fill(-1);
  rooms.forEach((def, ri) => {
    const r = getRoom(def.id);
    const bx = def.gx * CELL_W - ox;
    const by = def.gy * CELL_H - oy;
    for (let y = 0; y < r.h; y++) {
      for (let x = 0; x < r.w; x++) {
        const i = (by + y) * w + bx + x;
        tiles[i] = r.tiles[y * r.w + x] ?? T.Solid;
        room[i] = ri;
      }
    }
  });
  cached = { w, h, ox, oy, tiles, room, roomIds: rooms.map((r) => r.id) };
  return cached;
}

/** Position globale d'une entité (caractère de carte) dans une salle. */
export function spawnCell(grid: WorldGrid, roomId: string, ch: string): { x: number; y: number } {
  const def = allRooms().find((r) => r.id === roomId);
  if (!def) throw new Error(`Salle inconnue : ${roomId}`);
  const s = getRoom(roomId).spawns.find((sp) => sp.ch === ch);
  if (!s) throw new Error(`Pas de « ${ch} » dans ${roomId}`);
  return { x: def.gx * CELL_W - grid.ox + s.tx, y: def.gy * CELL_H - grid.oy + s.ty };
}

export interface Kit {
  abilities: Partial<Record<AbilityId, boolean>>;
  bosses: Partial<Record<BossId, boolean>>;
  /**
   * Cases (pieds de Lio) d'où un rebond sur ennemi est possible, voir
   * `pogoCells`. Absent : le modèle ignore le rebond.
   */
  pogo?: Uint8Array;
}

/**
 * Règles de traversée d'une tuile selon les capacités. Les obstacles
 * cassables sont considérés comme franchissables dès que l'outil est acquis
 * (approximation généreuse : on peut toujours les briser en s'y prenant bien).
 */
export interface TileRules {
  /** Le corps de Lio peut occuper la case. */
  pass: (t: number) => boolean;
  /** La case porte Lio (sol, plateforme, obstacle encore intact). */
  support: (t: number) => boolean;
}

export function tileRules(kit: Kit): TileRules {
  const b = kit.bosses;
  const gate = !!(b.gardien && b.reine && b.leviathan && b.fondeur);
  const a = kit.abilities;
  const pass = (t: number): boolean => {
    switch (t) {
      case T.Empty:
      case T.OneWay:
      case T.Breakable: // cède sous le Diapason
      case T.Lock: // herse ouverte hors combat
        return true;
      case T.Crystal:
        return !!a.echo;
      case T.Cracked:
        return !!a.plongeon;
      case T.Gate:
        return gate;
      default:
        return false; // roche, hors salle, pics, eau profonde
    }
  };
  const support = (t: number): boolean => t === -1 || t === T.Solid || t === T.OneWay || t === T.Crystal || t === T.Cracked || t === T.Breakable || (t === T.Gate && !gate);
  return { pass, support };
}
