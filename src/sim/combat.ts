import { COMBAT, PHYS, TILE } from '../core/constants';
import type { Enemy, GameState, Rect } from '../core/types';
import { getRoom } from '../world/world';
import { T } from '../world/tiles';
import { circleRect, overlap, type RoomGeom } from './collision';
import { ENEMY_STATS } from './enemies';
import { bossHarmless, bossInvulnerable } from './bosses';
import { emit, newId } from './events';
import { attackActive, attackBox, has } from './player';
import { projectileBox } from './projectiles';

/** Inflige des dégâts au joueur (avec recul et invulnérabilité). */
export function hurtPlayer(g: GameState, fromX: number, dmg = 1): void {
  const p = g.player;
  if (p.invuln > 0 || g.mode !== 'play') return;
  p.hp = Math.max(0, p.hp - dmg);
  p.invuln = COMBAT.invulnFrames;
  p.hurtTimer = COMBAT.hurtLockFrames;
  const dir = p.x + p.w / 2 < fromX ? -1 : 1;
  p.vx = dir * 3.2;
  p.vy = -4.2;
  p.dashTimer = 0;
  p.plunging = false;
  p.healTimer = 0;
  p.attackTimer = 0;
  g.shake = Math.max(g.shake, 8);
  emit(g, 'hurt', p.x + p.w / 2, p.y + p.h / 2);
}

function damageEnemy(g: GameState, e: Enemy, dmg: number, fromX: number): void {
  if (e.boss && bossInvulnerable(e)) {
    emit(g, 'clang', e.x + e.w / 2, e.y + e.h / 2);
    return;
  }
  e.hp -= dmg;
  e.flash = 8;
  const dir = e.x + e.w / 2 < fromX ? -1 : 1;
  if (!e.boss) {
    const heavy = ENEMY_STATS[e.kind as keyof typeof ENEMY_STATS]?.heavy;
    e.vx = dir * (heavy ? 1.2 : 2.6);
    if (!ENEMY_STATS[e.kind as keyof typeof ENEMY_STATS]?.flying) e.vy = -1.5;
    e.stun = heavy ? 6 : 14;
  }
  if (e.boss && e.kind === 'sourdine' && (e.d.phase ?? 1) === 2) e.d.shellHits = (e.d.shellHits ?? 0) + 1;
  emit(g, e.boss ? 'boss_hit' : 'hit', e.x + e.w / 2, e.y + e.h / 2);
  g.player.resonance = Math.min(COMBAT.maxResonance, g.player.resonance + 1);
}

/** Le Crabe-Gong pare les coups portés face à son gong. */
function blockedByShield(g: GameState, e: Enemy): boolean {
  if (e.kind !== 'crabegong' || g.player.attackDir !== 'side') return false;
  const fromRight = g.player.x + g.player.w / 2 > e.x + e.w / 2;
  return (fromRight && e.facing > 0) || (!fromRight && e.facing < 0);
}

export function resolveCombat(g: GameState, geom: RoomGeom): void {
  const p = g.player;
  // --- Frappe du Diapason ---
  if (attackActive(p)) {
    const box = attackBox(p);
    let pogo = false;
    for (const e of g.enemies) {
      if (e.hp <= 0 || p.attackHits.includes(e.id) || !overlap(box, e)) continue;
      p.attackHits.push(e.id);
      if (blockedByShield(g, e)) {
        emit(g, 'clang', e.x + e.w / 2, e.y + e.h / 2);
        p.vx = (p.x < e.x ? -1 : 1) * 2.5;
        continue;
      }
      damageEnemy(g, e, 1, p.x + p.w / 2);
      if (p.attackDir === 'down') pogo = true;
      else if (p.attackDir === 'side' && p.onGround) p.vx = -p.facing * 1.6;
    }
    // Murs fissurés et pics (rebond sur les pics vers le bas).
    if (p.attackHits.indexOf(-1) < 0) {
      const hit = hitTiles(g, geom, box);
      if (hit.breakable || hit.spike) p.attackHits.push(-1);
    }
    if (pogo) {
      p.vy = PHYS.pogoVel;
      p.airJumps = 1;
      p.canAirDash = true;
      p.plunging = false;
    }
  }

  // --- Contacts ennemis ---
  const hurtBox: Rect = { x: p.x + 1, y: p.y + 2, w: p.w - 2, h: p.h - 2 };
  for (const e of g.enemies) {
    if (e.hp <= 0) continue;
    if (e.boss && bossHarmless(e)) continue;
    // Plongeon sur un ennemi : dégâts lourds et rebond.
    if (p.plunging && overlap({ x: p.x, y: p.y + p.h - 6, w: p.w, h: 10 }, e) && p.y + p.h < e.y + 12) {
      damageEnemy(g, e, e.boss ? 3 : 2, p.x + p.w / 2);
      p.plunging = false;
      p.vy = PHYS.pogoVel;
      p.invuln = Math.max(p.invuln, 12);
      emit(g, 'slam', p.x + p.w / 2, p.y + p.h);
      continue;
    }
    if (overlap(hurtBox, e)) hurtPlayer(g, e.x + e.w / 2, 1);
  }
  for (const pr of g.projectiles) {
    if (pr.warn > 0) continue;
    if (overlap(hurtBox, projectileBox(pr))) {
      hurtPlayer(g, pr.x, pr.dmg);
      if (pr.kind !== 'root' && pr.kind !== 'molten' && pr.kind !== 'wave') pr.life = 0;
    }
  }

  // --- Morts ---
  for (const e of g.enemies) {
    if (e.hp > 0 || e.state === 'dead') continue;
    if (e.boss) {
      if (e.state !== 'dying') {
        e.state = 'dying';
        e.t = 0;
        g.projectiles = [];
        emit(g, 'boss_die', e.x + e.w / 2, e.y + e.h / 2);
      }
      continue;
    }
    e.state = 'dead';
    emit(g, 'kill', e.x + e.w / 2, e.y + e.h / 2, e.kind);
    dropNotes(g, e.x + e.w / 2, e.y + e.h / 2, ENEMY_STATS[e.kind as keyof typeof ENEMY_STATS]?.notes ?? 1);
  }
  g.enemies = g.enemies.filter((e) => e.state !== 'dead');
}

export function dropNotes(g: GameState, x: number, y: number, n: number): void {
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + ((i - (n - 1) / 2) * 0.5);
    g.pickups.push({ id: newId(g), kind: 'note', x, y, vx: Math.cos(a) * 1.8, vy: Math.sin(a) * 2.8 - 1, value: 1, age: 0 });
  }
}

function hitTiles(g: GameState, geom: RoomGeom, box: Rect): { breakable: boolean; spike: boolean } {
  const out = { breakable: false, spike: false };
  const x0 = Math.floor(box.x / TILE);
  const x1 = Math.floor((box.x + box.w) / TILE);
  const y0 = Math.floor(box.y / TILE);
  const y1 = Math.floor((box.y + box.h) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      if (tx < 0 || ty < 0 || tx >= geom.w || ty >= geom.h) continue;
      const t = geom.tiles[ty * geom.w + tx];
      if (t === T.Breakable) {
        breakTile(g, tx, ty);
        out.breakable = true;
      } else if (t === T.Spike) out.spike = true;
    }
  }
  return out;
}

/** Détruit définitivement une tuile (enregistré dans la progression). */
export function breakTile(g: GameState, tx: number, ty: number): void {
  const w = getRoom(g.roomId).w;
  const idx = ty * w + tx;
  if (g.tiles[idx] === T.Empty) return;
  g.tiles[idx] = T.Empty;
  const list = (g.progress.broken[g.roomId] ??= []);
  if (!list.includes(idx)) list.push(idx);
  emit(g, 'break', tx * TILE + TILE / 2, ty * TILE + TILE / 2);
}

/** Onde d'Écho : brise les Cristaux Sourds, étourdit, fissure la carapace de la Sourdine. */
export function doEcho(g: GameState, geom: RoomGeom): void {
  const p = g.player;
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  const R = COMBAT.echoRadius;
  p.echoCooldown = COMBAT.echoCooldown;
  p.echoFlash = 24;
  emit(g, 'echo', cx, cy);
  const r = Math.ceil(R / TILE);
  const tx0 = Math.floor(cx / TILE);
  const ty0 = Math.floor(cy / TILE);
  for (let ty = ty0 - r; ty <= ty0 + r; ty++) {
    for (let tx = tx0 - r; tx <= tx0 + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= geom.w || ty >= geom.h) continue;
      if (geom.tiles[ty * geom.w + tx] !== T.Crystal) continue;
      if (circleRect(cx, cy, R, { x: tx * TILE, y: ty * TILE, w: TILE, h: TILE })) breakTile(g, tx, ty);
    }
  }
  for (const e of g.enemies) {
    if (!circleRect(cx, cy, R, e)) continue;
    if (e.boss) {
      if (e.kind === 'sourdine' && (e.d.shell ?? 0) > 0) {
        e.d.shell = 0;
        e.d.shellTimer = 0;
        e.flash = 12;
        g.shake = 12;
        emit(g, 'break', e.x + e.w / 2, e.y + e.h / 2);
      } else damageEnemy(g, e, 1, cx);
    } else {
      damageEnemy(g, e, 1, cx);
      e.stun = 50;
    }
  }
}

/** Atterrissage du Plongeon : brise le sol fissuré sous les pieds. */
export function plungeImpact(g: GameState, geom: RoomGeom): void {
  const p = g.player;
  const ty = Math.floor((p.y + p.h + 2) / TILE);
  const x0 = Math.floor((p.x - 4) / TILE);
  const x1 = Math.floor((p.x + p.w + 4) / TILE);
  let broke = false;
  for (let tx = x0; tx <= x1; tx++) {
    if (geom.tiles[ty * geom.w + tx] === T.Cracked) {
      breakTile(g, tx, ty);
      broke = true;
      // Le sol fissuré cède sur toute sa largeur.
      for (const dir of [-1, 1]) {
        let x = tx + dir;
        while (geom.tiles[ty * geom.w + x] === T.Cracked) {
          breakTile(g, x, ty);
          x += dir;
        }
      }
    }
  }
  if (broke) {
    p.onGround = false;
    g.shake = 10;
  }
  for (const e of g.enemies) {
    if (e.boss) continue;
    if (Math.abs(e.x + e.w / 2 - (p.x + p.w / 2)) < 44 && Math.abs(e.y + e.h - (p.y + p.h)) < 24) damageEnemy(g, e, 1, p.x + p.w / 2);
  }
}

export function hasEcho(g: GameState): boolean {
  return has(g, 'echo');
}
