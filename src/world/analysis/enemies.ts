import { CELL_H, CELL_W } from '../../core/constants';
import type { BossId, EnemyKind } from '../../core/types';
import { ENEMY_CHAR } from '../types';
import { allRooms, getRoom } from '../world';
import { tileRules, type Kit, type WorldGrid } from './grid';

/**
 * Où un ennemi peut se trouver, pour modéliser le rebond (coup vers le bas
 * ou plongeon). Chaque zone est une sur-approximation tirée du comportement
 * codé dans `src/sim/enemies.ts` :
 * - marcheurs (patrouille, charge) : leur sol, et tout ce qu'ils atteignent
 *   en tombant d'un bord (un coup les repousse) ;
 * - sporelin : pareil, plus des bonds de 3 rangées et 3 colonnes, mais
 *   seulement quand Lio passe à moins de 170 px de lui en x (il reste
 *   sinon sur place) : sa zone dépend donc de là où Lio peut aller ;
 * - chauvecloche, sentinelle : un cercle autour de leur nid (le piqué part
 *   à moins de 110 / 150 px et dure au plus 55 / 36 images) ;
 * - luciodard, méduse : suivent Lio en x n'importe où, mais restent à ±2
 *   rangées de leur hauteur de départ ;
 * - spectre (traverse les murs) et boss : toute la salle.
 */

/** Rayons (en tuiles) des volants qui piquent depuis leur nid. */
export const SWOOP_RADIUS: Partial<Record<EnemyKind, number>> = { chauvecloche: 9, sentinelle: 10 };
/** Volants qui suivent Lio à hauteur fixe : écart vertical permis (rangées). */
export const HOVER_ROWS: Partial<Record<EnemyKind, number>> = { luciodard: 2, meduse: 2 };
/** Bond du sporelin : 5,6 px/image vers le haut, soit 2,3 tuiles (arrondi à 3). */
const HOP_ROWS: Partial<Record<EnemyKind, number>> = { sporelin: 3 };
/** Ennemis immobiles tant que Lio n'est pas à cette distance en x (tuiles, arrondi vers le haut). */
export const LURE_COLS: Partial<Record<EnemyKind, number>> = { sporelin: Math.ceil(170 / 16) };

interface RoomBox {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

function roomBox(grid: WorldGrid, ri: number): RoomBox {
  const def = allRooms()[ri];
  if (!def) throw new Error(`Salle ${ri} inconnue`);
  const x0 = def.gx * CELL_W - grid.ox;
  const y0 = def.gy * CELL_H - grid.oy;
  return { x0, y0, x1: x0 + def.cw * CELL_W - 1, y1: y0 + def.ch * CELL_H - 1 };
}

/** Marque toutes les cases de la boîte qui vérifient `keep`. */
function fillBox(grid: WorldGrid, b: RoomBox, out: Uint8Array, keep: (c: number, x: number, y: number) => boolean): void {
  for (let y = b.y0; y <= b.y1; y++) for (let x = b.x0; x <= b.x1; x++) if (keep(y * grid.w + x, x, y)) out[y * grid.w + x] = 1;
}

/** Marcheur : sol, chutes depuis les bords (avec dérive latérale), bonds éventuels. */
function walkerRegion(grid: WorldGrid, ri: number, start: number, hop: number, pass: (t: number) => boolean, support: (t: number) => boolean, out: Uint8Array, awake: (c: number) => boolean): void {
  const w = grid.w;
  const free = (c: number): boolean => grid.room[c] === ri && pass(grid.tiles[c] ?? -1);
  const grounded = (c: number): boolean => support(grid.tiles[c + w] ?? -1);
  const seen = new Uint8Array(grid.tiles.length);
  const stack = [start];
  seen[start] = 1;
  const visit = (c: number): void => {
    if (!seen[c] && free(c)) {
      seen[c] = 1;
      stack.push(c);
    }
  };
  while (stack.length > 0) {
    const c = stack.pop() as number;
    out[c] = 1;
    if (grounded(c)) {
      if (!awake(c)) continue;
      visit(c - 1);
      visit(c + 1);
      // Bond : monter de `hop` rangées puis dériver d'autant de colonnes.
      for (let up = 1, n = c - w; up <= hop && free(n); up++, n -= w) {
        for (let d = -hop; d <= hop; d++) visit(n + d);
      }
    } else {
      visit(c + w);
      visit(c + w - 1);
      visit(c + w + 1);
    }
  }
}

/**
 * Colonnes de chaque salle où Lio peut passer (cases `touched`), pour savoir
 * si un ennemi qui attend Lio peut se mettre en mouvement.
 */
function touchedColumns(grid: WorldGrid, touched: Uint8Array | undefined): Map<number, Uint8Array> {
  const cols = new Map<number, Uint8Array>();
  if (!touched) return cols;
  for (let c = 0; c < touched.length; c++) {
    if (!touched[c]) continue;
    const ri = grid.room[c] ?? -1;
    let row = cols.get(ri);
    if (!row) cols.set(ri, (row = new Uint8Array(grid.w)));
    row[c % grid.w] = 1;
  }
  return cols;
}

/**
 * Cases (dilatées d'une tuile : corps jusqu'à 24 px) qu'un ennemi peut occuper.
 * `touched` : cases que Lio peut traverser (sans elles, les ennemis qui
 * l'attendent restent à leur place).
 */
export function enemyCells(grid: WorldGrid, kit: Kit, touched?: Uint8Array): Uint8Array {
  const { pass, support } = tileRules(kit);
  const cols = touchedColumns(grid, touched);
  const body = new Uint8Array(grid.tiles.length);
  allRooms().forEach((def, ri) => {
    const box = roomBox(grid, ri);
    if (def.boss && !kit.bosses[def.boss as BossId]) fillBox(grid, box, body, (c) => grid.room[c] === ri);
    for (const s of getRoom(def.id).spawns) {
      const kind = ENEMY_CHAR[s.ch];
      if (!kind) continue;
      const hx = box.x0 + s.tx;
      const hy = box.y0 + s.ty;
      const home = hy * grid.w + hx;
      const swoop = SWOOP_RADIUS[kind];
      const hover = HOVER_ROWS[kind];
      if (kind === 'spectre') fillBox(grid, box, body, (c) => grid.room[c] === ri);
      else if (swoop !== undefined) fillBox(grid, box, body, (c, x, y) => grid.room[c] === ri && Math.hypot(x - hx, y - hy) <= swoop);
      else if (hover !== undefined) fillBox(grid, box, body, (c, _x, y) => grid.room[c] === ri && Math.abs(y - hy) <= hover);
      else {
        const lure = LURE_COLS[kind];
        const row = cols.get(ri);
        const awake = (c: number): boolean => {
          if (lure === undefined) return true;
          if (!row) return false;
          const x = c % grid.w;
          for (let d = -lure; d <= lure; d++) if (row[x + d]) return true;
          return false;
        };
        walkerRegion(grid, ri, home, HOP_ROWS[kind] ?? 0, pass, support, body, awake);
      }
    }
  });
  const out = new Uint8Array(body.length);
  const w = grid.w;
  for (let c = w + 1; c < body.length - w - 1; c++) {
    if (body[c] || body[c - 1] || body[c + 1] || body[c - w] || body[c + w]) out[c] = 1;
  }
  return out;
}

/**
 * Cases où Lio (pieds dans la case `c`) peut rebondir : la frappe vers le bas
 * couvre 28 px sous ses pieds et 22 px de large, donc les deux rangées sous
 * elle, une colonne de chaque côté.
 */
export function pogoCells(grid: WorldGrid, kit: Kit, touched?: Uint8Array): Uint8Array {
  const e = enemyCells(grid, kit, touched);
  const w = grid.w;
  const out = new Uint8Array(e.length);
  for (let c = 2 * w + 1; c < e.length - 2 * w - 1; c++) {
    for (const d of [w - 1, w, w + 1, 2 * w - 1, 2 * w, 2 * w + 1]) {
      if (e[c + d]) {
        out[c] = 1;
        break;
      }
    }
  }
  return out;
}
