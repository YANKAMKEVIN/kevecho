import { TILE } from '../core/constants';
import { nextRandom, randRange } from '../core/rng';
import type { BossId, Enemy, GameState } from '../core/types';
import { moveRect, standing, type RoomGeom } from './collision';
import { createEnemy } from './enemies';
import { emit, newId } from './events';
import { spawnProjectile } from './projectiles';
import { getRoom } from '../world/world';
import { T } from '../world/tiles';

interface BossStats { w: number; h: number; hp: number; name: string; title: string }

export const BOSS_STATS: Record<BossId, BossStats> = {
  gardien: { w: 44, h: 56, hp: 26, name: "Le Gardien d'Ambre", title: 'Automate des profondeurs' },
  reine: { w: 40, h: 60, hp: 32, name: 'La Reine Mycélienne', title: 'Souveraine des spores' },
  leviathan: { w: 64, h: 40, hp: 38, name: 'Le Léviathan des Vannes', title: 'Gardien des eaux closes' },
  fondeur: { w: 52, h: 64, hp: 44, name: 'Le Maître-Fondeur', title: 'Forgeron des cloches' },
  sourdine: { w: 72, h: 88, hp: 56, name: 'La Sourdine', title: 'Le silence incarné' },
};

export function createBoss(g: GameState, id: BossId, tx: number, ty: number, roomW: number): Enemy {
  const s = BOSS_STATS[id];
  // Sol de l'arène : première tuile pleine sous le point d'apparition.
  const room = getRoom(g.roomId);
  let fy = ty + 1;
  while (fy < room.h - 1 && room.tiles[fy * room.w + tx] !== T.Solid) fy++;
  const floorY = fy * TILE;
  const x = tx * TILE + TILE / 2 - s.w / 2;
  const y = id === 'sourdine' ? floorY - s.h - 90 : floorY - s.h - 0.01;
  return {
    id: newId(g), kind: id, boss: true, x, y, w: s.w, h: s.h, vx: 0, vy: 0, hp: s.hp, maxHp: s.hp,
    facing: -1, state: 'intro', t: 0, flash: 0, stun: 0, homeX: x, homeY: y, onGround: false,
    d: { floorY, left: 2 * TILE, right: (roomW - 2) * TILE, phase: 1, shell: 0, anchor: 2 },
  };
}

function px(g: GameState): number {
  return g.player.x + g.player.w / 2;
}
function cx(e: Enemy): number {
  return e.x + e.w / 2;
}
function setState(e: Enemy, s: string): void {
  e.state = s;
  e.t = 0;
}
function pick<T>(g: GameState, items: readonly T[]): T {
  return items[Math.floor(nextRandom(g.rng) * items.length)] as T;
}
function waves(g: GameState, x: number, floorY: number, speed: number): void {
  for (const dir of [-1, 1]) {
    spawnProjectile(g, { kind: 'wave', x: x + dir * 10, y: floorY, vx: dir * speed, vy: 0, r: 8, w: 16, h: 14, gravity: 0, life: 150, dmg: 1, warn: 0 });
  }
  g.shake = Math.max(g.shake, 10);
  emit(g, 'slam', x, floorY);
}

function walkPhysics(geom: RoomGeom, e: Enemy): void {
  e.vy = Math.min(e.vy + 0.35, 9);
  const r = moveRect(geom, e, false);
  e.onGround = r.landed || standing(geom, e, false);
}

export function updateBoss(g: GameState, geom: RoomGeom, e: Enemy): void {
  e.t++;
  if (e.flash > 0) e.flash--;
  if (e.state === 'intro') {
    if (e.kind !== 'sourdine') walkPhysics(geom, e);
    if (e.t > 80) setState(e, 'idle');
    return;
  }
  if (e.state === 'dying') {
    e.vx = 0;
    if (e.t % 8 === 0) emit(g, 'boss_hit', e.x + randRange(g.rng, 0, e.w), e.y + randRange(g.rng, 0, e.h));
    g.shake = Math.max(g.shake, 4);
    return;
  }
  switch (e.kind as BossId) {
    case 'gardien': return gardien(g, geom, e);
    case 'reine': return reine(g, e);
    case 'leviathan': return leviathan(g, e);
    case 'fondeur': return fondeur(g, geom, e);
    case 'sourdine': return sourdine(g, e);
  }
}

function gardien(g: GameState, geom: RoomGeom, e: Enemy): void {
  const floorY = e.d.floorY ?? 0;
  const rage = e.hp < e.maxHp / 2 ? 1.25 : 1;
  switch (e.state) {
    case 'idle':
      e.facing = px(g) > cx(e) ? 1 : -1;
      e.vx = e.facing * 0.8 * rage;
      if (e.t > 80 / rage) setState(e, pick(g, ['slamWind', 'chargeWind', 'rockWind', 'slamWind']));
      break;
    case 'slamWind':
      e.vx = 0;
      if (e.t > 34 / rage) {
        waves(g, cx(e) + e.facing * 24, floorY, 3.2 * rage);
        setState(e, 'recover');
      }
      break;
    case 'chargeWind':
      e.vx = 0;
      e.facing = px(g) > cx(e) ? 1 : -1;
      if (e.t > 40) setState(e, 'charge');
      break;
    case 'charge': {
      e.vx = e.facing * 3.8 * rage;
      const hitWall = (e.facing > 0 && e.x + e.w >= (e.d.right ?? 0) - 2) || (e.facing < 0 && e.x <= (e.d.left ?? 0) + 2);
      if (hitWall || e.t > 120) {
        e.vx = 0;
        g.shake = 14;
        emit(g, 'slam', cx(e), floorY);
        for (let i = 0; i < 3; i++) {
          spawnProjectile(g, { kind: 'rock', x: randRange(g.rng, (e.d.left ?? 0) + 20, (e.d.right ?? 0) - 20), y: floorY - 200, vx: 0, vy: 0, r: 7, gravity: 0.28, life: 220, dmg: 1, warn: 40 + i * 12 });
        }
        setState(e, 'stunned');
      }
      break;
    }
    case 'stunned':
      e.vx = 0;
      if (e.t > 75) setState(e, 'idle');
      break;
    case 'rockWind':
      e.vx = 0;
      if (e.t === 20) {
        for (let i = 0; i < 5; i++) {
          const x = i === 0 ? px(g) : randRange(g.rng, (e.d.left ?? 0) + 20, (e.d.right ?? 0) - 20);
          spawnProjectile(g, { kind: 'rock', x, y: floorY - 210, vx: 0, vy: 0, r: 7, gravity: 0.28, life: 220, dmg: 1, warn: 45 + i * 10 });
        }
        emit(g, 'slam', cx(e), floorY);
        g.shake = 8;
      }
      if (e.t > 60) setState(e, 'idle');
      break;
    default:
      e.vx = 0;
      if (e.t > 36) setState(e, 'idle');
  }
  walkPhysics(geom, e);
}

const REINE_ANCHORS = [0.2, 0.5, 0.8];

function reine(g: GameState, e: Enemy): void {
  const left = e.d.left ?? 0;
  const right = e.d.right ?? 0;
  const floorY = e.d.floorY ?? 0;
  const fast = e.hp < e.maxHp / 2 ? 0.75 : 1;
  e.facing = px(g) > cx(e) ? 1 : -1;
  e.vx = 0;
  switch (e.state) {
    case 'idle':
      if (e.t > 50 * fast) setState(e, pick(g, ['spores', 'roots', 'teleport', 'roots', 'spores', 'summon']));
      break;
    case 'spores':
      if (e.t === 20 || e.t === 50) {
        const n = 9;
        for (let i = 0; i < n; i++) {
          const a = Math.PI + (i / (n - 1)) * Math.PI + (e.t === 50 ? 0.17 : 0);
          spawnProjectile(g, { kind: 'spore', x: cx(e), y: e.y + 14, vx: Math.cos(a) * 1.6, vy: Math.sin(a) * 1.6, r: 5, gravity: 0.012, life: 240, dmg: 1, warn: 0 });
        }
        emit(g, 'shoot', cx(e), e.y);
      }
      if (e.t > 80) setState(e, 'idle');
      break;
    case 'roots':
      if (e.t === 10) {
        for (const off of [0, -56, 56]) {
          spawnProjectile(g, { kind: 'root', x: Math.max(left + 8, Math.min(right - 8, px(g) + off)), y: floorY, vx: 0, vy: 0, r: 7, w: 14, h: 50, gravity: 0, life: 80, dmg: 1, warn: 48 * fast });
        }
      }
      if (e.t > 70) setState(e, 'idle');
      break;
    case 'teleport':
      if (e.t === 30) {
        let next = Math.floor(nextRandom(g.rng) * 3);
        if (next === e.d.anchor) next = (next + 1) % 3;
        e.d.anchor = next;
        e.x = left + (right - left) * (REINE_ANCHORS[next] ?? 0.5) - e.w / 2;
      }
      if (e.t > 60) setState(e, 'idle');
      break;
    case 'summon': {
      const count = g.enemies.filter((o) => o.kind === 'sporelin').length;
      if (e.t === 20 && count < 2) {
        const s = createEnemy(g, 'sporelin', Math.floor(cx(e) / TILE), Math.floor(floorY / TILE) - 1);
        g.enemies.push(s);
      }
      if (e.t > 40) setState(e, 'idle');
      break;
    }
    default:
      setState(e, 'idle');
  }
}

/** La Reine est intangible pendant sa téléportation. */
export function bossInvulnerable(e: Enemy): boolean {
  if (e.state === 'intro' || e.state === 'dying') return true;
  if (e.kind === 'reine' && e.state === 'teleport') return true;
  if (e.kind === 'leviathan' && e.state === 'submerged') return true;
  if (e.kind === 'sourdine' && (e.d.shell ?? 0) > 0) return true;
  return false;
}

/** Le boss n'inflige pas de dégâts de contact dans ces états. */
export function bossHarmless(e: Enemy): boolean {
  return bossInvulnerable(e) && !(e.kind === 'sourdine' && (e.d.shell ?? 0) > 0);
}

function leviathan(g: GameState, e: Enemy): void {
  const left = e.d.left ?? 0;
  const right = e.d.right ?? 0;
  const floorY = e.d.floorY ?? 0;
  const side = e.d.side ?? 1;
  const fast = e.hp < e.maxHp / 2 ? 1.2 : 1;
  const sideX = side > 0 ? right - 56 : left + 56;
  switch (e.state) {
    case 'idle':
      setState(e, 'submerged');
      break;
    case 'submerged':
      e.x = sideX - e.w / 2;
      e.y = floorY + 30;
      e.vx = 0;
      e.vy = 0;
      if (e.t > 50 / fast) setState(e, pick(g, ['emerge', 'leapWind', 'emerge']));
      break;
    case 'emerge':
      e.facing = px(g) > cx(e) ? 1 : -1;
      e.y += ((floorY - e.h - 10) - e.y) * 0.15;
      if (e.t === 40 || e.t === 70 || (fast > 1 && e.t === 100)) {
        const dx = px(g) - cx(e);
        const dy = g.player.y - e.y;
        const d = Math.hypot(dx, dy) || 1;
        spawnProjectile(g, { kind: 'water', x: cx(e) + e.facing * 26, y: e.y + 14, vx: (dx / d) * 2.6, vy: (dy / d) * 2.6 - 1.5, r: 6, gravity: 0.05, life: 200, dmg: 1, warn: 0 });
        emit(g, 'shoot', cx(e), e.y);
      }
      if (e.t > 150) setState(e, 'dive');
      break;
    case 'leapWind':
      e.y += ((floorY - 6) - e.y) * 0.2;
      if (e.t > 40) {
        setState(e, 'leap');
        e.vx = -side * 4.4 * fast;
        e.vy = -8.2;
        e.facing = side > 0 ? -1 : 1;
      }
      break;
    case 'leap':
      e.vy += 0.22;
      e.x += e.vx;
      e.y += e.vy;
      if (e.y > floorY + 10 && e.vy > 0) {
        e.d.side = -side;
        emit(g, 'slam', cx(e), floorY);
        g.shake = 10;
        setState(e, 'submerged');
      }
      break;
    case 'dive':
      e.y += 3;
      if (e.t > 20) {
        if (nextRandom(g.rng) < 0.5) e.d.side = -side;
        setState(e, 'submerged');
      }
      break;
    default:
      setState(e, 'submerged');
  }
}

function fondeur(g: GameState, geom: RoomGeom, e: Enemy): void {
  const floorY = e.d.floorY ?? 0;
  const left = e.d.left ?? 0;
  const right = e.d.right ?? 0;
  const rage = e.hp < e.maxHp / 2 ? 1.2 : 1;
  switch (e.state) {
    case 'idle':
      e.facing = px(g) > cx(e) ? 1 : -1;
      e.vx = e.facing * 0.7 * rage;
      if (e.t > 75 / rage) setState(e, pick(g, ['hammerWind', 'pour', 'leapWind', 'hammerWind']));
      break;
    case 'hammerWind':
      e.vx = 0;
      if (e.t > 34 / rage) {
        waves(g, cx(e) + e.facing * 30, floorY, 3.4 * rage);
        setState(e, 'recover');
      }
      break;
    case 'pour':
      e.vx = 0;
      if (e.t === 25) {
        const base = px(g);
        for (const off of [-90, -30, 30, 90]) {
          const x = Math.max(left + 20, Math.min(right - 20, base + off + randRange(g.rng, -10, 10)));
          spawnProjectile(g, { kind: 'molten', x, y: floorY, vx: 0, vy: 0, r: 10, w: 34, h: 10, gravity: 0, life: 230, dmg: 1, warn: 45 });
        }
        emit(g, 'shoot', cx(e), e.y);
      }
      if (e.t > 60) setState(e, 'idle');
      break;
    case 'leapWind':
      e.vx = 0;
      if (e.t > 26) {
        const airtime = (2 * 9) / 0.35;
        e.vx = Math.max(-4.5, Math.min(4.5, (px(g) - cx(e)) / airtime));
        e.vy = -9;
        e.onGround = false;
        setState(e, 'leap');
      }
      break;
    case 'leap':
      if (e.onGround && e.t > 5) {
        e.vx = 0;
        waves(g, cx(e), floorY, 3 * rage);
        setState(e, 'recover');
      }
      break;
    default:
      e.vx = 0;
      if (e.t > 40) setState(e, 'idle');
  }
  walkPhysics(geom, e);
}

function sourdine(g: GameState, e: Enemy): void {
  const left = e.d.left ?? 0;
  const right = e.d.right ?? 0;
  const floorY = e.d.floorY ?? 0;
  const phase2 = e.hp <= e.maxHp / 2;
  if (phase2 && e.d.phase === 1) {
    e.d.phase = 2;
    e.d.shell = 1;
    e.d.shellHits = 0;
    emit(g, 'phase', cx(e), e.y);
    g.shake = 20;
  }
  const targetY = phase2 ? floorY - e.h - 34 : floorY - e.h - 92;
  const mid = (left + right) / 2;
  const sway = Math.sin(g.frame / 90) * (right - left) * 0.3;
  e.x += (mid + sway - e.w / 2 - e.x) * 0.02;
  e.y += (targetY + Math.sin(g.frame / 40) * 8 - e.y) * 0.05;
  e.facing = px(g) > cx(e) ? 1 : -1;
  const fast = phase2 ? 0.75 : 1;
  if (phase2 && (e.d.shell ?? 0) === 0) {
    e.d.shellTimer = (e.d.shellTimer ?? 0) + 1;
    if ((e.d.shellTimer ?? 0) > 420 || (e.d.shellHits ?? 0) >= 7) {
      e.d.shell = 1;
      e.d.shellHits = 0;
      e.d.shellTimer = 0;
    }
  }
  switch (e.state) {
    case 'idle':
      if (e.t > 60 * fast) setState(e, pick(g, ['orbs', 'sweep', 'bells', 'sweep']));
      break;
    case 'orbs':
      if (e.t === 20) {
        for (let i = -1; i <= 1; i++) {
          spawnProjectile(g, { kind: 'silence', x: cx(e) + i * 24, y: e.y + e.h * 0.6, vx: i * 1.2, vy: 1.2, r: 7, gravity: 0, life: 260, dmg: 1, warn: 0, homing: 0.035 });
        }
        emit(g, 'shoot', cx(e), e.y);
      }
      if (e.t > 50) setState(e, 'idle');
      break;
    case 'sweep':
      if (e.t === 10) {
        const fromLeft = nextRandom(g.rng) < 0.5;
        spawnProjectile(g, { kind: 'wave', x: fromLeft ? left - 20 : right + 20, y: floorY, vx: (fromLeft ? 1 : -1) * (phase2 ? 4.4 : 3.8), vy: 0, r: 13, w: 46, h: 26, gravity: 0, life: 320, dmg: 1, warn: 50 });
      }
      if (e.t > 70) setState(e, 'idle');
      break;
    case 'bells':
      if (e.t === 15) {
        const n = phase2 ? 6 : 4;
        for (let i = 0; i < n; i++) {
          const x = i === 0 ? px(g) : randRange(g.rng, left + 20, right - 20);
          spawnProjectile(g, { kind: 'bell', x, y: floorY - 230, vx: 0, vy: 0, r: 9, gravity: 0.3, life: 230, dmg: 1, warn: 45 + i * 8 });
        }
      }
      if (e.t > 60) setState(e, 'idle');
      break;
    default:
      setState(e, 'idle');
  }
}
