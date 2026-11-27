import { COMBAT } from '../core/constants';
import type { Enemy, Player } from '../core/types';
import { attackActive } from '../sim/player';
import { flashSprite, trimmedSprite, type Drawable } from './assets';

/** Dessine une image recadrée, pieds en (x, y), hauteur h, retournée si dir < 0. */
export function drawSprite(ctx: CanvasRenderingContext2D, name: string, x: number, feetY: number, h: number, dir: number, opts: { flash?: boolean; alpha?: number; rot?: number; sx?: number; sy?: number } = {}): boolean {
  const s = trimmedSprite(name);
  if (!s) return false;
  const image: Drawable = opts.flash ? (flashSprite(name) ?? s.img) : s.img;
  const scale = h / s.h;
  const w = s.w * scale;
  ctx.save();
  ctx.translate(x, feetY);
  if (opts.rot) ctx.rotate(opts.rot);
  ctx.scale((dir < 0 ? -1 : 1) * (opts.sx ?? 1), opts.sy ?? 1);
  if (opts.alpha !== undefined) ctx.globalAlpha *= opts.alpha;
  ctx.drawImage(image, -w / 2, -h, w, h);
  ctx.restore();
  return true;
}

function lioPose(p: Player): number {
  if (p.dashTimer > 0) return 6;
  if (p.wallDir !== 0) return 7;
  if (p.attackTimer > COMBAT.attackFrames - 10) return 5;
  if (!p.onGround) return p.vy < 0 ? 3 : 4;
  if (Math.abs(p.vx) > 0.4) return Math.floor(p.animTime / 8) % 2 === 0 ? 1 : 2;
  return 0;
}

export function drawPlayer(ctx: CanvasRenderingContext2D, p: Player, time: number): void {
  const cx = p.x + p.w / 2;
  const feet = p.y + p.h;
  if (p.invuln > 0 && Math.floor(p.invuln / 4) % 2 === 0 && p.hurtTimer === 0) ctx.globalAlpha = 0.45;
  const pose = lioPose(p);
  // Écrasement/étirement pour donner du poids.
  let sx = 1;
  let sy = 1;
  if (p.landTimer > 0) {
    sy = 1 - p.landTimer * 0.02;
    sx = 1 + p.landTimer * 0.02;
  } else if (!p.onGround && p.vy < -3) {
    sy = 1.06;
    sx = 0.95;
  }
  const bob = pose === 0 ? Math.sin(time / 18) * 0.6 : 0;
  const h = 36;
  const drawn =
    drawSprite(ctx, `lio_${pose}`, cx, feet + bob, h, p.facing, { sx, sy, flash: p.hurtTimer > 8 }) ||
    drawSprite(ctx, 'lio', cx, feet + bob, h, p.facing, { sx, sy, flash: p.hurtTimer > 8, rot: !p.onGround ? p.vx * 0.04 : Math.sin(p.animTime / 4) * (Math.abs(p.vx) > 0.4 ? 0.06 : 0) });
  if (!drawn) drawLioProcedural(ctx, p, cx, feet, time, pose);
  ctx.globalAlpha = 1;
  if (attackActive(p) || p.attackTimer > COMBAT.attackFrames - 10) drawSlash(ctx, p);
}

/** Lio dessinée en code (si les illustrations ne sont pas encore là). */
function drawLioProcedural(ctx: CanvasRenderingContext2D, p: Player, cx: number, feet: number, time: number, pose: number): void {
  ctx.save();
  ctx.translate(cx, feet);
  ctx.scale(p.facing, 1);
  const run = pose === 1 || pose === 2;
  const legA = run ? Math.sin(p.animTime / 3) * 4 : 0;
  // jambes
  ctx.fillStyle = '#1b1d33';
  ctx.fillRect(-4 + legA * 0.5, -6, 3, 6);
  ctx.fillRect(1 - legA * 0.5, -6, 3, 6);
  // cape en cloche
  const flare = !p.onGround ? 3 : run ? 2 : 0;
  ctx.fillStyle = '#10142a';
  ctx.beginPath();
  ctx.moveTo(-9 - flare, -4);
  ctx.quadraticCurveTo(-8, -20, 0, -24);
  ctx.quadraticCurveTo(8, -20, 8 + flare * 0.4, -4);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#2b3a78';
  ctx.beginPath();
  ctx.moveTo(-8 - flare, -5);
  ctx.quadraticCurveTo(-7, -19, 0, -22.5);
  ctx.quadraticCurveTo(7, -19, 7 + flare * 0.4, -5);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#e2b25a';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.moveTo(-8 - flare, -5);
  ctx.lineTo(7 + flare * 0.4, -5);
  ctx.stroke();
  // écharpe qui flotte
  const wave = Math.sin(time / 6) * 2;
  ctx.fillStyle = '#ffb54a';
  ctx.beginPath();
  ctx.moveTo(-2, -21);
  ctx.quadraticCurveTo(-10, -22 + wave, -15 - Math.abs(p.vx) * 2, -19 + wave * 1.5);
  ctx.lineTo(-14 - Math.abs(p.vx) * 2, -16 + wave);
  ctx.quadraticCurveTo(-9, -18, -2, -18);
  ctx.fill();
  // capuche et visage
  ctx.fillStyle = '#10142a';
  ctx.beginPath();
  ctx.arc(0, -28, 8, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#2b3a78';
  ctx.beginPath();
  ctx.arc(0, -28.5, 7, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.ellipse(2, -27, 4.6, 4.4, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#10142a';
  ctx.fillRect(3.2, -28.5, 1.6, 2.6);
  ctx.fillStyle = '#46e0d0';
  ctx.fillRect(3.6, -28.2, 0.8, 0.9);
  // pointe de capuche
  ctx.fillStyle = '#10142a';
  ctx.beginPath();
  ctx.moveTo(-6, -32);
  ctx.quadraticCurveTo(-12, -36, -13, -31);
  ctx.quadraticCurveTo(-9, -31, -6, -28);
  ctx.fill();
  // Diapason
  const att = pose === 5;
  ctx.save();
  ctx.translate(5, -14);
  ctx.rotate(att ? -0.2 : -1.2);
  ctx.strokeStyle = '#c9873a';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(13, 0);
  ctx.moveTo(13, 0);
  ctx.lineTo(18, -3);
  ctx.moveTo(13, 0);
  ctx.lineTo(18, 3);
  ctx.stroke();
  ctx.fillStyle = '#46e0d0';
  ctx.globalAlpha = 0.6 + Math.sin(time / 8) * 0.3;
  ctx.beginPath();
  ctx.arc(18, 0, 2.2, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
  ctx.restore();
}

function drawSlash(ctx: CanvasRenderingContext2D, p: Player): void {
  const elapsed = COMBAT.attackFrames - p.attackTimer;
  const k = Math.min(1, elapsed / 8);
  const cx = p.x + p.w / 2;
  const cy = p.y + p.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  if (p.attackDir === 'up') ctx.rotate(-Math.PI / 2);
  else if (p.attackDir === 'down') ctx.rotate(Math.PI / 2);
  else if (p.facing < 0) ctx.scale(-1, 1);
  ctx.globalCompositeOperation = 'lighter';
  const alpha = 1 - k * 0.8;
  ctx.strokeStyle = `rgba(110,240,225,${alpha})`;
  ctx.lineWidth = 5 * (1 - k * 0.5);
  ctx.beginPath();
  ctx.arc(4, 0, 22, -1.1 + k * 0.4, 1.1 - k * 0.2 + k * 0.6);
  ctx.stroke();
  ctx.strokeStyle = `rgba(255,240,200,${alpha})`;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  ctx.arc(4, 0, 24, -0.9 + k * 0.4, 0.9 + k * 0.4);
  ctx.stroke();
  // ondes sonores
  for (let i = 0; i < 2; i++) {
    ctx.strokeStyle = `rgba(70,224,208,${alpha * 0.5})`;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(20 + k * 8, 0, 4 + i * 4 + k * 6, -1, 1);
    ctx.stroke();
  }
  ctx.restore();
}

const ENEMY_DRAW_H: Record<string, number> = {
  rampemousse: 20, chauvecloche: 24, sporelin: 22, luciodard: 24, crabegong: 24, meduse: 28,
  fondeux: 34, salamandre: 20, sentinelle: 34, spectre: 34,
  gardien: 78, reine: 86, leviathan: 70, fondeur: 92, sourdine: 140,
};

/** Couleurs des silhouettes procédurales (avant l'arrivée des illustrations). */
const ENEMY_COLORS: Record<string, [string, string]> = {
  rampemousse: ['#6b5a3e', '#9aa0a8'], chauvecloche: ['#7a5a9a', '#c9873a'], sporelin: ['#2a8a8a', '#46e0d0'],
  luciodard: ['#2a4a6a', '#9effef'], crabegong: ['#2a4a7a', '#c9873a'], meduse: ['#3a6a9a', '#a8e8ff'],
  fondeux: ['#5a3020', '#ff8a3a'], salamandre: ['#201818', '#ff7a2a'], sentinelle: ['#a88a4a', '#fff0c0'],
  spectre: ['#6a6e78', '#ffffff'], gardien: ['#6a4a2a', '#ffb54a'], reine: ['#3a2a6a', '#46e0d0'],
  leviathan: ['#2a4a6a', '#7fd6ff'], fondeur: ['#6a3a1a', '#ff7a3a'], sourdine: ['#5a5e68', '#46e0d0'],
};

export function drawEnemy(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const cx = e.x + e.w / 2;
  const feet = e.y + e.h;
  const h = ENEMY_DRAW_H[e.kind] ?? e.h * 1.4;
  const name = e.boss ? `b_${e.kind}` : `e_${e.kind}`;
  let dir: number = e.facing;
  // Les boss sont peints tournés vers la gauche.
  if (e.boss) dir = -e.facing;
  let rot = 0;
  let sx = 1;
  let sy = 1;
  let yoff = 0;
  const flying = ['chauvecloche', 'luciodard', 'meduse', 'sentinelle', 'spectre', 'sourdine'].includes(e.kind);
  if (flying) yoff = Math.sin(time / 10 + e.id) * 1.5;
  else if (Math.abs(e.vx) > 0.2) {
    sy = 1 + Math.sin(time / 4 + e.id) * 0.05;
    sx = 2 - sy;
  }
  if (e.state === 'wind' || e.state.endsWith('Wind')) {
    sx = 1.08;
    sy = 0.94;
    rot = Math.sin(time) * 0.03;
  }
  if (e.state === 'charge' || e.state === 'dive') rot = e.facing * 0.12;
  if (e.stun > 0 && !e.boss) rot = Math.sin(time / 2) * 0.1;
  let alpha = 1;
  if (e.kind === 'reine' && e.state === 'teleport') alpha = Math.abs(30 - e.t) / 30;
  if (e.kind === 'spectre') alpha = 0.75 + Math.sin(time / 15) * 0.15;
  if (e.state === 'dying') alpha = Math.max(0, 1 - e.t / 130);
  if (e.kind === 'leviathan' && e.state === 'submerged') return;
  const ok = drawSprite(ctx, name, cx, feet + yoff + (e.boss && e.kind === 'leviathan' ? 14 : 0), h, dir, { flash: e.flash > 4, alpha, rot, sx, sy });
  if (!ok) drawEnemyProcedural(ctx, e, cx, feet + yoff, h, alpha, time);
  if (e.kind === 'sourdine' && (e.d.shell ?? 0) > 0) drawShell(ctx, e, time);
}

function drawEnemyProcedural(ctx: CanvasRenderingContext2D, e: Enemy, cx: number, feet: number, h: number, alpha: number, time: number): void {
  const [body, glow] = ENEMY_COLORS[e.kind] ?? ['#555', '#fff'];
  const w = Math.max(e.w * 1.2, h * 0.7);
  ctx.save();
  ctx.globalAlpha *= alpha;
  ctx.translate(cx, feet);
  ctx.scale(e.facing, 1);
  ctx.fillStyle = '#0c0a14';
  ctx.beginPath();
  ctx.ellipse(0, -h / 2, w / 2 + 1.5, h / 2 + 1.5, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = e.flash > 4 ? '#fff6e0' : body;
  ctx.beginPath();
  ctx.ellipse(0, -h / 2, w / 2, h / 2, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.arc(w * 0.18, -h * 0.6, Math.max(1.5, h * 0.07), 0, Math.PI * 2);
  ctx.arc(w * 0.32, -h * 0.6, Math.max(1.5, h * 0.07), 0, Math.PI * 2);
  ctx.fill();
  ctx.globalAlpha *= 0.25 + Math.sin(time / 12) * 0.1;
  ctx.fillStyle = glow;
  ctx.beginPath();
  ctx.ellipse(0, -h * 0.35, w * 0.3, h * 0.15, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawShell(ctx: CanvasRenderingContext2D, e: Enemy, time: number): void {
  const cx = e.x + e.w / 2;
  const cy = e.y + e.h / 2;
  ctx.save();
  ctx.translate(cx, cy);
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + time / 80;
    const r = e.w * 0.75;
    ctx.fillStyle = i % 2 ? '#9aa0ac' : '#c8ccd6';
    ctx.beginPath();
    ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
    ctx.lineTo(Math.cos(a + 0.25) * (r + 16), Math.sin(a + 0.25) * (r + 16));
    ctx.lineTo(Math.cos(a + 0.5) * r, Math.sin(a + 0.5) * r);
    ctx.fill();
  }
  ctx.strokeStyle = 'rgba(200,204,214,0.5)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, e.w * 0.75, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}
