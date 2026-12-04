import { TILE } from '../core/constants';
import type { GameState, Pickup } from '../core/types';
import { ABILITIES } from '../sim/content';
import { getRoom } from '../world/world';
import { img } from './assets';
import { drawSprite } from './sprites';

/** Cloches de repos, personnages, objets et décor interactif. */
export function drawProps(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  const room = getRoom(g.roomId);
  let npc = 0;
  for (const s of room.spawns) {
    const x = s.tx * TILE + TILE / 2;
    const feet = (s.ty + 1) * TILE;
    if (s.ch === 'S') {
      const active = g.progress.bellRoom === g.roomId && Math.abs(g.progress.bellX - x) < 2;
      drawGlow(ctx, x, feet - 22, active ? 46 : 30, active ? '#ffc46b' : '#ffb54a', 0.25 + Math.sin(time / 25) * 0.08);
      if (!drawSprite(ctx, 'o_cloche_repos', x, feet + 1, 40, 1)) drawBellProc(ctx, x, feet, time);
      if (g.prompt === 'bell' && g.promptId.startsWith(g.roomId)) drawPrompt(ctx, x, feet - 46, 'Sonner', time);
    } else if (s.ch === 'N') {
      const id = room.def.npcs?.[npc++];
      if (!id) continue;
      const name = id === 'mere' ? 'mere_carillon' : 'tintin';
      const bob = Math.sin(time / 30 + s.tx) * 0.5;
      if (!drawSprite(ctx, name, x, feet + bob, id === 'mere' ? 34 : 36, 1)) drawNpcProc(ctx, x, feet, id === 'mere');
      if (g.promptId === id && (g.prompt === 'npc' || g.prompt === 'shop')) drawPrompt(ctx, x, feet - 44, id === 'tintin' ? 'Marchander' : 'Parler', time);
    }
  }
  if (g.roomId === 'sanct') drawCarillon(ctx, g, time);
  for (const it of g.pickups) drawPickup(ctx, it, time);
}

function drawGlow(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, color: string, alpha: number): void {
  ctx.save();
  ctx.globalCompositeOperation = 'lighter';
  ctx.globalAlpha = alpha;
  const grad = ctx.createRadialGradient(x, y, 0, x, y, r);
  grad.addColorStop(0, color);
  grad.addColorStop(1, 'transparent');
  ctx.fillStyle = grad;
  ctx.fillRect(x - r, y - r, r * 2, r * 2);
  ctx.restore();
}

function drawPrompt(ctx: CanvasRenderingContext2D, x: number, y: number, label: string, time: number): void {
  const yy = y + Math.sin(time / 12) * 1.5;
  ctx.save();
  // Invite en relevé d'instrument : verre, filet de phosphore à gauche, flèche vers le haut.
  ctx.font = '9px "Share Tech Mono", ui-monospace, monospace';
  const w = ctx.measureText(label).width + 20;
  ctx.fillStyle = 'rgba(7,9,12,0.88)';
  ctx.fillRect(x - w / 2, yy - 8, w, 13);
  ctx.fillStyle = '#ffb000';
  ctx.fillRect(x - w / 2, yy - 8, 1.5, 13);
  ctx.beginPath();
  ctx.moveTo(x - w / 2 + 5, yy + 1);
  ctx.lineTo(x - w / 2 + 8.5, yy - 4);
  ctx.lineTo(x - w / 2 + 12, yy + 1);
  ctx.fill();
  ctx.fillStyle = '#d8dee6';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, x - w / 2 + 14, yy - 1.5);
  ctx.restore();
}

function drawBellProc(ctx: CanvasRenderingContext2D, x: number, feet: number, time: number): void {
  ctx.save();
  ctx.translate(x, feet);
  ctx.fillStyle = '#4a2e1a';
  ctx.fillRect(-12, -34, 3, 34);
  ctx.fillRect(9, -34, 3, 34);
  ctx.fillRect(-14, -36, 28, 4);
  ctx.rotate(Math.sin(time / 40) * 0.05);
  ctx.fillStyle = '#c9873a';
  ctx.beginPath();
  ctx.moveTo(-8, -12);
  ctx.quadraticCurveTo(-7, -30, 0, -30);
  ctx.quadraticCurveTo(7, -30, 8, -12);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#ffd77a';
  ctx.fillRect(-8, -14, 16, 2);
  ctx.restore();
}

function drawNpcProc(ctx: CanvasRenderingContext2D, x: number, feet: number, old: boolean): void {
  ctx.save();
  ctx.translate(x, feet);
  ctx.fillStyle = old ? '#e8dcc0' : '#6a4a8a';
  ctx.beginPath();
  ctx.moveTo(-9, 0);
  ctx.quadraticCurveTo(-8, -24, 0, -26);
  ctx.quadraticCurveTo(8, -24, 9, 0);
  ctx.fill();
  ctx.fillStyle = '#f4ead2';
  ctx.beginPath();
  ctx.arc(0, -28, 6, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = old ? '#c9873a' : '#ffd77a';
  ctx.beginPath();
  ctx.moveTo(-7, -30);
  ctx.quadraticCurveTo(0, -42, 7, -30);
  ctx.fill();
  ctx.restore();
}

/** Le Grand Carillon du Sanctuaire : une cloche s'illumine par boss vaincu. */
function drawCarillon(ctx: CanvasRenderingContext2D, g: GameState, time: number): void {
  const cx = 25.5 * TILE;
  const base = 12 * TILE;
  const bosses = ['gardien', 'reine', 'leviathan', 'fondeur'] as const;
  const art = img('o_carillon_coeur');
  if (art) {
    ctx.globalAlpha = 0.95;
    ctx.drawImage(art, cx - 36, base - 70, 72, 72);
    ctx.globalAlpha = 1;
  }
  bosses.forEach((b, i) => {
    const x = cx - 27 + i * 18;
    const y = base - 40 - (i % 2) * 10;
    const lit = !!g.progress.bosses[b];
    if (lit) drawGlow(ctx, x, y, 22, '#ffd77a', 0.5 + Math.sin(time / 15 + i) * 0.15);
    if (!art) {
      ctx.strokeStyle = '#3a2a1a';
      ctx.beginPath();
      ctx.moveTo(x, base - 64);
      ctx.lineTo(x, y - 8);
      ctx.stroke();
      ctx.fillStyle = lit ? '#ffcf6a' : '#6a6e78';
      ctx.beginPath();
      ctx.moveTo(x - 6, y + 4);
      ctx.quadraticCurveTo(x - 5, y - 8, x, y - 8);
      ctx.quadraticCurveTo(x + 5, y - 8, x + 6, y + 4);
      ctx.fill();
    }
  });
}

function drawPickup(ctx: CanvasRenderingContext2D, it: Pickup, time: number): void {
  const float = Math.sin(time / 15 + it.id) * 2;
  if (it.kind === 'note') {
    drawGlow(ctx, it.x, it.y, 8, '#46e0d0', 0.6);
    if (!drawSprite(ctx, 'o_note', it.x, it.y + 5, 10, 1)) {
      ctx.fillStyle = '#9effef';
      ctx.beginPath();
      ctx.arc(it.x, it.y, 2.5, 0, Math.PI * 2);
      ctx.fill();
    }
    return;
  }
  if (it.kind === 'chest') {
    if (!drawSprite(ctx, 'o_coffre', it.x, it.y + 8, 18, 1)) {
      ctx.fillStyle = '#6a4220';
      ctx.fillRect(it.x - 9, it.y - 6, 18, 14);
      ctx.fillStyle = '#c9873a';
      ctx.fillRect(it.x - 9, it.y - 2, 18, 2);
    }
    return;
  }
  const y = it.y + float;
  drawGlow(ctx, it.x, y, 34, '#ffd77a', 0.45 + Math.sin(time / 10) * 0.15);
  const name = it.kind === 'fragment' ? 'o_fragment' : it.kind === 'carillon' ? 'o_carillon_coeur' : it.ability ? ABILITIES[it.ability].icon : 'o_fragment';
  const size = it.kind === 'carillon' ? 48 : 22;
  if (!drawSprite(ctx, name, it.x, y + size / 2, size, 1)) {
    ctx.fillStyle = it.kind === 'fragment' ? '#ff8a6a' : '#ffd77a';
    ctx.beginPath();
    ctx.arc(it.x, y, 7, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = '#fff4c0';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
}
