import { TILE } from '../core/constants';
import type { Enemy, EnemyKind, GameState } from '../core/types';
import { moveRect, solidAt, standing, type RoomGeom } from './collision';
import { emit, newId } from './events';
import { spawnProjectile } from './projectiles';

interface EnemyStats {
  w: number;
  h: number;
  hp: number;
  flying: boolean;
  ghost?: boolean;
  notes: number;
  heavy?: boolean;
}

export const ENEMY_STATS: Record<EnemyKind, EnemyStats> = {
  rampemousse: { w: 18, h: 14, hp: 3, flying: false, notes: 2 },
  chauvecloche: { w: 16, h: 14, hp: 2, flying: true, notes: 2 },
  sporelin: { w: 16, h: 16, hp: 3, flying: false, notes: 3 },
  luciodard: { w: 16, h: 14, hp: 3, flying: true, notes: 3 },
  crabegong: { w: 22, h: 16, hp: 4, flying: false, notes: 4 },
  meduse: { w: 16, h: 18, hp: 2, flying: true, notes: 3 },
  fondeux: { w: 22, h: 24, hp: 6, flying: false, notes: 5, heavy: true },
  salamandre: { w: 22, h: 12, hp: 4, flying: false, notes: 4 },
  sentinelle: { w: 18, h: 22, hp: 5, flying: true, notes: 5 },
  spectre: { w: 18, h: 22, hp: 4, flying: true, ghost: true, notes: 5 },
};

export function createEnemy(g: GameState, kind: EnemyKind, tx: number, ty: number): Enemy {
  const s = ENEMY_STATS[kind];
  const x = tx * TILE + TILE / 2 - s.w / 2;
  const y = s.flying ? ty * TILE + TILE / 2 - s.h / 2 : (ty + 1) * TILE - s.h - 0.01;
  return {
    id: newId(g), kind, boss: false, x, y, w: s.w, h: s.h, vx: 0, vy: 0, hp: s.hp, maxHp: s.hp,
    facing: -1, state: 'idle', t: (tx * 7 + ty * 13) % 60, flash: 0, stun: 0, homeX: x, homeY: y,
    onGround: false, d: {},
  };
}

function pdx(g: GameState, e: Enemy): number {
  return g.player.x + g.player.w / 2 - (e.x + e.w / 2);
}
function pdy(g: GameState, e: Enemy): number {
  return g.player.y + g.player.h / 2 - (e.y + e.h / 2);
}
function pdist(g: GameState, e: Enemy): number {
  return Math.hypot(pdx(g, e), pdy(g, e));
}

/** Marcheur : fait demi-tour au bord du vide ou contre un mur. */
function patrol(geom: RoomGeom, e: Enemy, speed: number): void {
  if (!e.onGround) return;
  const aheadX = e.facing > 0 ? e.x + e.w + 1 : e.x - 1;
  const footTy = Math.floor((e.y + e.h + 2) / TILE);
  const midTy = Math.floor((e.y + e.h / 2) / TILE);
  const tx = Math.floor(aheadX / TILE);
  if (!solidAt(geom, tx, footTy) || solidAt(geom, tx, midTy)) e.facing = e.facing > 0 ? -1 : 1;
  e.vx = e.facing * speed;
}

function physics(geom: RoomGeom, e: Enemy, flying: boolean, ghost: boolean): void {
  if (ghost) {
    e.x += e.vx;
    e.y += e.vy;
    return;
  }
  if (!flying) {
    e.vy = Math.min(e.vy + 0.4, 7);
  }
  const res = moveRect(geom, e, true);
  if (res.hitX && !flying) e.facing = e.facing > 0 ? -1 : 1;
  e.onGround = !flying && (res.landed || standing(geom, e, true));
}

function flyToward(e: Enemy, tx: number, ty: number, speed: number, accel = 0.12): void {
  const dx = tx - (e.x + e.w / 2);
  const dy = ty - (e.y + e.h / 2);
  const d = Math.hypot(dx, dy) || 1;
  e.vx += ((dx / d) * speed - e.vx) * accel;
  e.vy += ((dy / d) * speed - e.vy) * accel;
}

export function updateEnemy(g: GameState, geom: RoomGeom, e: Enemy): void {
  if (e.boss) return;
  const kind = e.kind as EnemyKind;
  const st = ENEMY_STATS[kind];
  e.t++;
  if (e.flash > 0) e.flash--;
  if (e.stun > 0) {
    e.stun--;
    e.vx *= 0.85;
    if (st.flying) e.vy *= 0.85;
    physics(geom, e, st.flying, !!st.ghost);
    return;
  }
  const px = g.player.x + g.player.w / 2;
  const py = g.player.y + g.player.h / 2;
  switch (kind) {
    case 'rampemousse':
      patrol(geom, e, 0.6);
      break;
    case 'crabegong':
      patrol(geom, e, 0.5);
      break;
    case 'chauvecloche': {
      if (e.state === 'idle') {
        e.vx = Math.cos(e.t / 30) * 0.4;
        e.vy = Math.sin(e.t / 20) * 0.4;
        if (pdist(g, e) < 110) {
          e.state = 'swoop';
          e.d.tx = px;
          e.d.ty = py;
          e.t = 0;
        }
      } else if (e.state === 'swoop') {
        flyToward(e, e.d.tx ?? px, e.d.ty ?? py, 2.3, 0.15);
        if (e.t > 55) e.state = 'return';
      } else {
        flyToward(e, e.homeX + e.w / 2, e.homeY + e.h / 2, 1.3);
        if (Math.hypot(e.x - e.homeX, e.y - e.homeY) < 4 || e.t > 200) {
          e.state = 'idle';
          e.t = 0;
        }
      }
      e.facing = e.vx >= 0 ? 1 : -1;
      break;
    }
    case 'sporelin': {
      if (e.onGround) {
        e.vx *= 0.7;
        if (e.t > 55 && Math.abs(pdx(g, e)) < 170) {
          e.facing = pdx(g, e) > 0 ? 1 : -1;
          e.vx = e.facing * 1.7;
          e.vy = -5.6;
          e.onGround = false;
          e.t = 0;
        }
      }
      break;
    }
    case 'luciodard': {
      const side = pdx(g, e) > 0 ? -1 : 1;
      flyToward(e, px + side * 90, e.homeY + Math.sin(e.t / 25) * 14, 1.2, 0.05);
      e.facing = pdx(g, e) > 0 ? 1 : -1;
      if (e.t % 130 === 0 && pdist(g, e) < 220) {
        const dx = pdx(g, e);
        const dy = pdy(g, e);
        const d = Math.hypot(dx, dy) || 1;
        spawnProjectile(g, { kind: 'orb', x: e.x + e.w / 2, y: e.y + e.h / 2, vx: (dx / d) * 1.9, vy: (dy / d) * 1.9, r: 4, gravity: 0, life: 200, dmg: 1, warn: 0 });
        emit(g, 'shoot', e.x, e.y);
      }
      break;
    }
    case 'meduse': {
      e.vy = Math.cos(e.t / 28) * 0.7;
      e.vx = Math.abs(pdx(g, e)) < 130 ? Math.sign(pdx(g, e)) * 0.35 : (e.homeX - e.x) * 0.01;
      break;
    }
    case 'fondeux': {
      if (e.state === 'idle') {
        patrol(geom, e, 0.45);
        if (e.onGround && Math.abs(pdx(g, e)) < 130 && Math.abs(pdy(g, e)) < 30) {
          e.state = 'wind';
          e.t = 0;
          e.facing = pdx(g, e) > 0 ? 1 : -1;
        }
      } else if (e.state === 'wind') {
        e.vx = 0;
        if (e.t > 32) {
          e.state = 'charge';
          e.t = 0;
        }
      } else if (e.state === 'charge') {
        e.vx = e.facing * 2.7;
        const aheadX = e.facing > 0 ? e.x + e.w + 2 : e.x - 2;
        const wall = solidAt(geom, Math.floor(aheadX / TILE), Math.floor((e.y + e.h / 2) / TILE));
        const ledge = !solidAt(geom, Math.floor(aheadX / TILE), Math.floor((e.y + e.h + 2) / TILE));
        if (wall || ledge || e.t > 60) {
          e.state = 'tired';
          e.t = 0;
          e.vx = 0;
          if (wall) emit(g, 'slam', e.x + e.w / 2, e.y + e.h);
        }
      } else if (e.t > 45) {
        e.state = 'idle';
        e.t = 0;
      } else e.vx = 0;
      break;
    }
    case 'salamandre': {
      patrol(geom, e, 0.3);
      if (e.t % 120 === 60 && Math.abs(pdx(g, e)) < 190) {
        e.facing = pdx(g, e) > 0 ? 1 : -1;
        const vx = Math.max(-3, Math.min(3, pdx(g, e) / 45));
        spawnProjectile(g, { kind: 'ember', x: e.x + e.w / 2 + e.facing * 10, y: e.y + 2, vx, vy: -4.2, r: 4, gravity: 0.18, life: 160, dmg: 1, warn: 0 });
        emit(g, 'shoot', e.x, e.y);
      }
      break;
    }
    case 'sentinelle': {
      if (e.state === 'idle') {
        flyToward(e, e.homeX + e.w / 2 + Math.sin(e.t / 40) * 20, e.homeY + e.h / 2, 0.8, 0.06);
        e.facing = pdx(g, e) > 0 ? 1 : -1;
        if (pdist(g, e) < 150 && e.t > 40) {
          e.state = 'wind';
          e.t = 0;
          e.d.tx = px;
          e.d.ty = py;
        }
      } else if (e.state === 'wind') {
        e.vx *= 0.8;
        e.vy = -0.6;
        if (e.t > 30) {
          e.state = 'dive';
          e.t = 0;
          const dx = (e.d.tx ?? px) - (e.x + e.w / 2);
          const dy = (e.d.ty ?? py) - (e.y + e.h / 2);
          const d = Math.hypot(dx, dy) || 1;
          e.vx = (dx / d) * 3.4;
          e.vy = (dy / d) * 3.4;
        }
      } else if (e.state === 'dive') {
        if (e.t > 36) {
          e.state = 'return';
          e.t = 0;
        }
      } else {
        flyToward(e, e.homeX + e.w / 2, e.homeY + e.h / 2, 1.4);
        if (e.t > 70) {
          e.state = 'idle';
          e.t = 0;
        }
      }
      break;
    }
    case 'spectre': {
      flyToward(e, px, py, 0.55, 0.04);
      e.facing = pdx(g, e) > 0 ? 1 : -1;
      break;
    }
  }
  physics(geom, e, st.flying, !!st.ghost);
  // Les volants restent dans la salle.
  if (st.flying && !st.ghost && (e.state === 'idle' || e.state === 'return')) {
    e.vx *= 0.98;
  }
}
