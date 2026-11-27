import { TILE } from '../core/constants';
import type { GameState, Projectile, Rect } from '../core/types';
import { solidAt, type RoomGeom } from './collision';
import { newId } from './events';

export function spawnProjectile(g: GameState, p: Omit<Projectile, 'id'>): Projectile {
  const proj: Projectile = { id: newId(g), ...p };
  g.projectiles.push(proj);
  return proj;
}

/** Boîte de dégâts d'un projectile (rectangulaire si w/h fournis). */
export function projectileBox(p: Projectile): Rect {
  if (p.w !== undefined && p.h !== undefined) return { x: p.x - p.w / 2, y: p.y - p.h, w: p.w, h: p.h };
  return { x: p.x - p.r, y: p.y - p.r, w: p.r * 2, h: p.r * 2 };
}

/** Projectiles qui traversent les murs ou restent posés. */
const PERSISTENT = new Set<Projectile['kind']>(['root', 'molten', 'silence']);

export function updateProjectiles(g: GameState, geom: RoomGeom): void {
  const px = g.player.x + g.player.w / 2;
  const py = g.player.y + g.player.h / 2;
  for (const p of g.projectiles) {
    p.life--;
    if (p.warn > 0) {
      p.warn--;
      continue;
    }
    if (p.homing) {
      const dx = px - p.x;
      const dy = py - p.y;
      const d = Math.hypot(dx, dy) || 1;
      const sp = Math.hypot(p.vx, p.vy) || 1;
      p.vx += ((dx / d) * sp - p.vx) * p.homing;
      p.vy += ((dy / d) * sp - p.vy) * p.homing;
    }
    p.vy += p.gravity;
    p.x += p.vx;
    p.y += p.vy;
    if (p.kind === 'wave') {
      // L'onde de choc glisse au sol et s'arrête contre un mur.
      const ahead = Math.floor((p.x + Math.sign(p.vx) * 6) / TILE);
      if (solidAt(geom, ahead, Math.floor((p.y - 4) / TILE))) p.life = 0;
      continue;
    }
    if (PERSISTENT.has(p.kind)) continue;
    if (solidAt(geom, Math.floor(p.x / TILE), Math.floor(p.y / TILE))) p.life = 0;
  }
  g.projectiles = g.projectiles.filter((p) => p.life > 0);
}
