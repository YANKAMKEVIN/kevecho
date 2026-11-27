import { COMBAT, PHYS, TILE } from '../core/constants';
import { horizontal, type InputFrame } from '../core/input';
import type { GameState, Player, Rect } from '../core/types';
import { moveRect, rectHitsSolid, solidAt, standing, type RoomGeom } from './collision';
import { emit } from './events';

export function createPlayer(x: number, y: number, hp: number): Player {
  return {
    x, y, w: PHYS.playerW, h: PHYS.playerH, vx: 0, vy: 0, facing: 1,
    onGround: false, coyote: 0, jumpBuffer: 0, jumping: false, airJumps: 0, canAirDash: true,
    dashTimer: 0, dashDir: 1, dashCooldown: 0, wallDir: 0, wallJumpLock: 0, plunging: false,
    attackTimer: 0, attackCooldown: 0, attackDir: 'side', attackHits: [],
    invuln: 0, hurtTimer: 0, hp, resonance: 0, healTimer: 0, echoCooldown: 0, echoFlash: 0,
    safeX: x, safeY: y, hazardTimer: 0, animTime: 0, landTimer: 0,
  };
}

export function has(g: GameState, a: keyof GameState['progress']['abilities']): boolean {
  return !!g.progress.abilities[a];
}

/** Zone de frappe du Diapason pour l'attaque en cours. */
export function attackBox(p: Player): Rect {
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  if (p.attackDir === 'up') return { x: cx - 11, y: p.y - 26, w: 22, h: 30 };
  if (p.attackDir === 'down') return { x: cx - 11, y: p.y + p.h - 4, w: 22, h: 28 };
  return p.facing > 0 ? { x: cx + 2, y: cy - 11, w: 28, h: 20 } : { x: cx - 30, y: cy - 11, w: 28, h: 20 };
}

export function attackActive(p: Player): boolean {
  const elapsed = COMBAT.attackFrames - p.attackTimer;
  return p.attackTimer > 0 && elapsed >= COMBAT.attackActiveStart && elapsed <= COMBAT.attackActiveEnd;
}

/** Met à jour le mouvement du joueur pour une frame. */
export function updatePlayer(g: GameState, geom: RoomGeom, held: InputFrame, press: InputFrame): void {
  const p = g.player;
  p.animTime++;
  if (p.invuln > 0) p.invuln--;
  if (p.dashCooldown > 0) p.dashCooldown--;
  if (p.attackCooldown > 0) p.attackCooldown--;
  if (p.attackTimer > 0) p.attackTimer--;
  if (p.echoCooldown > 0) p.echoCooldown--;
  if (p.echoFlash > 0) p.echoFlash--;
  if (p.wallJumpLock > 0) p.wallJumpLock--;
  if (p.landTimer > 0) p.landTimer--;

  const locked = p.hurtTimer > 0;
  if (p.hurtTimer > 0) p.hurtTimer--;
  const dir = locked ? 0 : horizontal(held);

  if (press.jump) p.jumpBuffer = PHYS.jumpBufferFrames;
  else if (p.jumpBuffer > 0) p.jumpBuffer--;

  // --- Soin (maintenu, au sol, immobile) ---
  if (!locked && held.heal && p.onGround && p.resonance >= COMBAT.healCost && p.hp < g.progress.maxHp && dir === 0 && p.dashTimer === 0) {
    p.healTimer++;
    p.vx *= 0.5;
    if (p.healTimer >= COMBAT.healFrames) {
      p.healTimer = 0;
      p.hp++;
      p.resonance -= COMBAT.healCost;
      emit(g, 'heal', p.x + p.w / 2, p.y);
    }
  } else p.healTimer = 0;
  const healing = p.healTimer > 0;

  // --- Ruée (Élan) / Plongeon ---
  if (!locked && press.dash && !healing) {
    if (!p.onGround && held.down && has(g, 'plongeon') && !p.plunging) {
      p.plunging = true;
      p.dashTimer = 0;
      p.vx = 0;
      p.vy = PHYS.plungeSpeed;
      emit(g, 'plunge', p.x + p.w / 2, p.y + p.h);
    } else if (has(g, 'elan') && p.dashCooldown === 0 && (p.onGround || p.canAirDash) && !p.plunging) {
      p.dashTimer = PHYS.dashFrames;
      p.dashDir = dir !== 0 ? dir : p.facing;
      p.facing = p.dashDir;
      p.dashCooldown = PHYS.dashFrames + PHYS.dashCooldown;
      if (!p.onGround) p.canAirDash = false;
      p.wallDir = 0;
      emit(g, 'dash', p.x + p.w / 2, p.y + p.h / 2);
    }
  }

  // --- Attaque ---
  if (!locked && press.attack && p.attackCooldown === 0 && !healing && !p.plunging) {
    p.attackTimer = COMBAT.attackFrames;
    p.attackCooldown = COMBAT.attackCooldown;
    p.attackHits = [];
    p.attackDir = held.up ? 'up' : held.down && !p.onGround ? 'down' : 'side';
    emit(g, 'attack', p.x + p.w / 2, p.y + p.h / 2, p.attackDir);
  }

  // --- Mouvement horizontal ---
  if (p.dashTimer > 0) {
    p.dashTimer--;
    p.vx = p.dashDir * PHYS.dashSpeed;
    p.vy = 0;
  } else if (p.plunging) {
    p.vx = 0;
  } else if (p.wallJumpLock > 0) {
    // trajectoire imposée par le saut mural
  } else {
    const target = healing ? 0 : dir * PHYS.runSpeed;
    const accel = p.onGround ? (dir !== 0 ? PHYS.runAccel : PHYS.runDecel) : PHYS.airAccel;
    if (p.vx < target) p.vx = Math.min(target, p.vx + accel);
    else if (p.vx > target) p.vx = Math.max(target, p.vx - accel);
    if (dir !== 0 && p.attackTimer === 0) p.facing = dir;
  }

  // --- Mur (Agrippe) ---
  p.wallDir = 0;
  if (has(g, 'agrippe') && !p.onGround && p.dashTimer === 0 && !p.plunging && p.vy >= 0) {
    const probeL = { x: p.x - 2, y: p.y + 4, w: 2, h: p.h - 8 };
    const probeR = { x: p.x + p.w, y: p.y + 4, w: 2, h: p.h - 8 };
    if (dir < 0 && rectHitsSolid(geom, probeL)) p.wallDir = -1;
    else if (dir > 0 && rectHitsSolid(geom, probeR)) p.wallDir = 1;
  }

  // --- Saut ---
  const canGroundJump = p.onGround || p.coyote > 0;
  if (!locked && p.jumpBuffer > 0 && !healing && !p.plunging) {
    if (held.down && p.onGround && onOneWay(geom, p) && p.dashTimer === 0) {
      // descendre d'une plateforme traversable
      p.y += 2;
      p.onGround = false;
      p.jumpBuffer = 0;
    } else if (canGroundJump) {
      p.vy = PHYS.jumpVel;
      p.jumping = true;
      p.onGround = false;
      p.coyote = 0;
      p.jumpBuffer = 0;
      p.dashTimer = 0;
      emit(g, 'jump', p.x + p.w / 2, p.y + p.h);
    } else if (p.wallDir !== 0 || (has(g, 'agrippe') && touchingWall(geom, p) !== 0 && p.dashTimer === 0)) {
      const wd = p.wallDir !== 0 ? p.wallDir : touchingWall(geom, p);
      p.vx = -wd * PHYS.wallJumpVx;
      p.vy = PHYS.wallJumpVy;
      p.facing = (wd > 0 ? -1 : 1);
      p.wallJumpLock = PHYS.wallJumpLock;
      p.jumping = true;
      p.jumpBuffer = 0;
      p.canAirDash = true;
      p.wallDir = 0;
      emit(g, 'walljump', p.x + p.w / 2, p.y + p.h / 2);
    } else if (has(g, 'envol') && p.airJumps > 0) {
      p.airJumps--;
      p.vy = PHYS.airJumpVel;
      p.jumping = true;
      p.jumpBuffer = 0;
      p.dashTimer = 0;
      emit(g, 'airjump', p.x + p.w / 2, p.y + p.h);
    }
  }
  if (p.jumping && !held.jump && p.vy < 0) {
    p.vy *= PHYS.jumpCut;
    p.jumping = false;
  }
  if (p.vy >= 0) p.jumping = false;

  // --- Gravité ---
  if (p.dashTimer === 0 && !p.plunging) {
    p.vy += PHYS.gravity;
    const maxFall = p.wallDir !== 0 ? PHYS.wallSlideMax : PHYS.maxFall;
    if (p.vy > maxFall) p.vy = maxFall;
  }

  const wasGround = p.onGround;
  const prevVy = p.vy;
  const res = moveRect(geom, p, !(held.down && p.jumpBuffer > 0));
  if (res.hitX && p.dashTimer > 0) p.dashTimer = 0;
  p.onGround = res.landed || (p.vy >= 0 && standing(geom, p, true));
  if (p.onGround) {
    p.coyote = PHYS.coyoteFrames;
    p.airJumps = 1;
    p.canAirDash = true;
    if (!wasGround) {
      p.landTimer = 8;
      if (p.plunging) {
        p.plunging = false;
        emit(g, 'slam', p.x + p.w / 2, p.y + p.h, 'player');
      } else if (prevVy > 3) emit(g, 'land', p.x + p.w / 2, p.y + p.h);
    }
    if (isSafeGround(geom, p)) {
      p.safeX = p.x;
      p.safeY = p.y;
    }
  } else if (p.coyote > 0) p.coyote--;
}

function onOneWay(geom: RoomGeom, p: Player): boolean {
  return standing(geom, p, true) && !standing(geom, p, false);
}

export function touchingWall(geom: RoomGeom, p: Player): -1 | 0 | 1 {
  if (rectHitsSolid(geom, { x: p.x - 2, y: p.y + 4, w: 2, h: p.h - 8 })) return -1;
  if (rectHitsSolid(geom, { x: p.x + p.w, y: p.y + 4, w: 2, h: p.h - 8 })) return 1;
  return 0;
}

function isSafeGround(geom: RoomGeom, p: Player): boolean {
  const ty = Math.floor((p.y + p.h + 1) / TILE);
  const x0 = Math.floor((p.x - 6) / TILE);
  const x1 = Math.floor((p.x + p.w + 6) / TILE);
  for (let tx = x0; tx <= x1; tx++) {
    if (!solidAt(geom, tx, ty)) return false;
    const t = geom.tiles[ty * geom.w + tx];
    if (t !== 1) return false; // uniquement de la roche stable
    const above = geom.tiles[(ty - 1) * geom.w + tx];
    if (above === 3) return false;
  }
  return true;
}
