import { CELL_H, CELL_W, TILE } from '../core/constants';
import { charToTile, ENTITY_CHARS } from './tiles';
import type { RoomDef } from './types';
import { ROOMS } from './rooms';

export interface ParsedRoom {
  def: RoomDef;
  w: number; // en tuiles
  h: number;
  tiles: number[];
  spawns: { ch: string; tx: number; ty: number; index: number }[];
}

const cache = new Map<string, ParsedRoom>();

export function parseRoom(def: RoomDef): ParsedRoom {
  const w = def.cw * CELL_W;
  const h = def.ch * CELL_H;
  if (def.map.length !== h) throw new Error(`Salle ${def.id} : ${def.map.length} lignes au lieu de ${h}`);
  const tiles: number[] = new Array<number>(w * h).fill(0);
  const spawns: ParsedRoom['spawns'] = [];
  const counters: Record<string, number> = {};
  def.map.forEach((row, ty) => {
    if (row.length !== w) throw new Error(`Salle ${def.id} ligne ${ty} : ${row.length} colonnes au lieu de ${w}`);
    for (let tx = 0; tx < w; tx++) {
      const ch = row[tx] ?? '.';
      if (ENTITY_CHARS.has(ch)) {
        const index = counters[ch] ?? 0;
        counters[ch] = index + 1;
        spawns.push({ ch, tx, ty, index });
      } else {
        tiles[ty * w + tx] = charToTile(ch);
      }
    }
  });
  return { def, w, h, tiles, spawns };
}

export function getRoom(id: string): ParsedRoom {
  let r = cache.get(id);
  if (!r) {
    const def = ROOMS.find((d) => d.id === id);
    if (!def) throw new Error(`Salle inconnue : ${id}`);
    r = parseRoom(def);
    cache.set(id, r);
  }
  return r;
}

/** Origine de la salle en pixels monde globaux. */
export function roomOrigin(def: RoomDef): { x: number; y: number } {
  return { x: def.gx * CELL_W * TILE, y: def.gy * CELL_H * TILE };
}

/** Salle qui occupe la cellule de carte (cx, cy), s'il y en a une. */
export function roomAtCell(cx: number, cy: number): RoomDef | undefined {
  return ROOMS.find((d) => cx >= d.gx && cx < d.gx + d.cw && cy >= d.gy && cy < d.gy + d.ch);
}

/** Salle qui contient le point global (px, py). */
export function roomAtGlobal(px: number, py: number): RoomDef | undefined {
  return roomAtCell(Math.floor(px / (CELL_W * TILE)), Math.floor(py / (CELL_H * TILE)));
}

export function allRooms(): readonly RoomDef[] {
  return ROOMS;
}
