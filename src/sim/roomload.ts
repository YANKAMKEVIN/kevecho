import { TILE } from '../core/constants';
import type { GameState } from '../core/types';
import { ENEMY_CHAR } from '../world/types';
import { getRoom, roomOrigin, roomAtGlobal } from '../world/world';
import { T } from '../world/tiles';
import { geomOf, rectHitsSolid } from './collision';
import { createEnemy } from './enemies';
import { emit, newId } from './events';

/** Charge une salle : tuiles (avec destructions persistantes), ennemis, objets. */
export function loadRoom(g: GameState, roomId: string): void {
  const room = getRoom(roomId);
  g.roomId = roomId;
  g.tiles = room.tiles.slice();
  for (const idx of g.progress.broken[roomId] ?? []) g.tiles[idx] = T.Empty;
  g.enemies = [];
  g.projectiles = [];
  g.pickups = [];
  g.bossActive = null;
  g.prompt = null;
  g.progress.visited[roomId] = true;
  for (const s of room.spawns) {
    const kind = ENEMY_CHAR[s.ch];
    if (kind) {
      g.enemies.push(createEnemy(g, kind, s.tx, s.ty));
      continue;
    }
    const x = s.tx * TILE + TILE / 2;
    const y = s.ty * TILE + TILE / 2;
    if (s.ch === 'H') {
      const key = `${roomId}:H${s.index}`;
      if (!g.progress.fragments[key]) g.pickups.push({ id: newId(g), kind: 'fragment', x, y, vx: 0, vy: 0, value: 1, key, age: 0 });
    } else if (s.ch === 'R' && room.def.relic && !g.progress.abilities[room.def.relic]) {
      g.pickups.push({ id: newId(g), kind: 'relic', x, y, vx: 0, vy: 0, value: 1, ability: room.def.relic, key: room.def.relic, age: 0 });
    } else if (s.ch === 'T') {
      const key = `${roomId}:T${s.index}`;
      if (!g.progress.chests[key]) g.pickups.push({ id: newId(g), kind: 'chest', x, y: (s.ty + 1) * TILE - 8, vx: 0, vy: 0, value: 30, key, age: 0 });
    } else if (s.ch === 'E' && g.progress.bosses.sourdine) {
      g.pickups.push({ id: newId(g), kind: 'carillon', x, y, vx: 0, vy: 0, value: 1, age: 0 });
    }
  }
  emit(g, 'room', 0, 0, roomId);
}

/** Position de spawn d'une entité par son caractère (première occurrence). */
export function spawnPos(roomId: string, ch: string, index = 0): { x: number; y: number } | null {
  const s = getRoom(roomId).spawns.find((sp) => sp.ch === ch && sp.index === index);
  return s ? { x: s.tx * TILE + TILE / 2, y: (s.ty + 1) * TILE } : null;
}

/** Place le joueur debout sur la position (pieds en y). */
export function placePlayerAt(g: GameState, x: number, feetY: number): void {
  const p = g.player;
  p.x = x - p.w / 2;
  p.y = feetY - p.h - 0.01;
  p.vx = 0;
  p.vy = 0;
  p.safeX = p.x;
  p.safeY = p.y;
}

/**
 * Si le joueur sort de la salle par une ouverture, charge la salle voisine.
 * Renvoie vrai si une transition a eu lieu.
 */
export function checkTransition(g: GameState): boolean {
  const room = getRoom(g.roomId);
  const p = g.player;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  const W = room.w * TILE;
  const H = room.h * TILE;
  let dir: 'L' | 'R' | 'U' | 'D' | null = null;
  if (cx < 0) dir = 'L';
  else if (cx > W) dir = 'R';
  else if (cy < 0) dir = 'U';
  else if (cy > H) dir = 'D';
  if (!dir) return false;
  const o = roomOrigin(room.def);
  const gx = o.x + cx;
  const gy = o.y + cy;
  // Point de recherche franchement dans la cellule voisine (évite les arrondis au bord).
  const lx = dir === 'L' ? o.x - 1 : dir === 'R' ? o.x + W + 1 : gx;
  const ly = dir === 'U' ? o.y - 1 : dir === 'D' ? o.y + H + 1 : gy;
  const next = roomAtGlobal(lx, ly);
  if (!next || next.id === room.def.id) {
    // Pas de voisin : on bloque au bord (ne devrait pas arriver, testé).
    p.x = Math.max(0, Math.min(W - p.w, p.x));
    p.y = Math.max(0, Math.min(H - p.h, p.y));
    return false;
  }
  const no = roomOrigin(next);
  const keep = { vx: p.vx, vy: p.vy };
  const prev = { x: p.x, y: p.y };
  const wasVisited = g.progress.visited[next.id];
  loadRoom(g, next.id);
  const nr = getRoom(next.id);
  p.x = gx - no.x - p.w / 2;
  p.y = gy - no.y - p.h / 2;
  if (dir === 'R') p.x = 1;
  if (dir === 'L') p.x = nr.w * TILE - p.w - 1;
  if (dir === 'D') p.y = 1;
  if (dir === 'U') {
    p.y = nr.h * TILE - p.h - 1;
    keep.vy = Math.min(keep.vy, -8.2);
  }
  if (rectHitsSolid(geomOf(g), p)) {
    // Passage encore obstrué de l'autre côté (cristal, sol fissuré) : on reste.
    if (!wasVisited) delete g.progress.visited[next.id];
    loadRoom(g, room.def.id);
    p.x = Math.max(0, Math.min(W - p.w, prev.x));
    p.y = Math.max(0, Math.min(H - p.h, prev.y));
    p.vx = 0;
    p.vy = Math.max(0, keep.vy);
    return false;
  }
  p.vx = keep.vx;
  p.vy = keep.vy;
  p.safeX = p.x;
  p.safeY = p.y;
  p.dashTimer = 0;
  g.transitionFade = 10;
  return true;
}
