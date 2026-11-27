import type { ZoneId } from '../core/types';
import { img } from './assets';
import { PALETTES } from './palette';
import type { Camera } from './renderer';

const procCache = new Map<string, HTMLCanvasElement>();

function hash(i: number, k: number): number {
  const x = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return x - Math.floor(x);
}

/** Décor lointain procédural : dégradé, piliers et halos (en attendant la peinture). */
function proceduralFar(zone: ZoneId): HTMLCanvasElement {
  const key = `far:${zone}`;
  const hit = procCache.get(key);
  if (hit) return hit;
  const pal = PALETTES[zone];
  const W = 960;
  const H = 540;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, pal.skyTop);
  g.addColorStop(1, pal.skyBottom);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  // Halos de lumière.
  for (let i = 0; i < 7; i++) {
    const x = hash(i, 1) * W;
    const y = hash(i, 2) * H * 0.7;
    const r = 60 + hash(i, 3) * 140;
    const rg = ctx.createRadialGradient(x, y, 0, x, y, r);
    rg.addColorStop(0, pal.accent + '40');
    rg.addColorStop(1, 'transparent');
    ctx.fillStyle = rg;
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // Silhouettes lointaines (stalactites, colonnes, cloches suspendues).
  for (let layer = 0; layer < 3; layer++) {
    ctx.fillStyle = layer === 0 ? pal.rock + '55' : layer === 1 ? pal.rockDark + '88' : pal.rockDark + 'cc';
    const base = H * (0.55 + layer * 0.15);
    ctx.beginPath();
    ctx.moveTo(0, H);
    for (let x = 0; x <= W; x += 24) {
      const y = base - hash(x + layer * 100, layer) * (80 - layer * 15) - Math.sin(x / (90 + layer * 40)) * 30;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, H);
    ctx.fill();
    // stalactites
    ctx.beginPath();
    for (let x = 0; x <= W; x += 30 + layer * 10) {
      const len = 30 + hash(x, layer + 7) * (90 - layer * 20);
      ctx.moveTo(x - 10, 0);
      ctx.lineTo(x, len * (0.6 + layer * 0.3));
      ctx.lineTo(x + 10, 0);
    }
    ctx.fill();
  }
  // Cloches suspendues lointaines.
  for (let i = 0; i < 6; i++) {
    const x = 80 + hash(i, 9) * (W - 160);
    const len = 40 + hash(i, 8) * 120;
    ctx.strokeStyle = pal.rockDark + 'aa';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, len);
    ctx.stroke();
    ctx.fillStyle = pal.rockDark + 'cc';
    ctx.beginPath();
    ctx.moveTo(x - 14, len + 24);
    ctx.quadraticCurveTo(x - 12, len, x, len);
    ctx.quadraticCurveTo(x + 12, len, x + 14, len + 24);
    ctx.fill();
  }
  procCache.set(key, c);
  return c;
}

/** Arrière-plan en deux couches de parallaxe, couvrant la vue. */
export function drawBackground(ctx: CanvasRenderingContext2D, zone: ZoneId, cam: Camera, viewW: number, viewH: number, roomW: number, roomH: number, time: number): void {
  const far = img(`fond_${zone}`) ?? proceduralFar(zone);
  // La couche lointaine bouge à 20 % de la caméra.
  const coverH = viewH * 1.25;
  const fw = (far.width / far.height) * coverH;
  const w = Math.max(fw, viewW * 1.25);
  const h = (far.height / far.width) * w;
  const maxX = Math.max(1, roomW - viewW);
  const maxY = Math.max(1, roomH - viewH);
  const ox = -(w - viewW) * (cam.x / maxX);
  const oy = -(h - viewH) * (cam.y / maxY);
  ctx.drawImage(far, ox, oy, w, h);
  const mid = img(`mid_${zone}`);
  if (mid) {
    const mh = viewH * 1.1;
    const mw = (mid.width / mid.height) * mh;
    const px = -((cam.x * 0.45) % mw);
    ctx.globalAlpha = 0.85;
    for (let x = px - mw; x < viewW + mw; x += mw) ctx.drawImage(mid, x, viewH - mh + 20 - (cam.y / maxY) * 20, mw, mh);
    ctx.globalAlpha = 1;
  }
  // Voile atmosphérique pour détacher le premier plan.
  const pal = PALETTES[zone];
  ctx.fillStyle = pal.skyTop + '55';
  ctx.fillRect(0, 0, viewW, viewH);
  // Rayons de lumière lents.
  ctx.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 3; i++) {
    const x = ((i * 220 + time * 0.08 - cam.x * 0.3) % (viewW + 300)) - 100;
    const grad = ctx.createLinearGradient(x, 0, x + 80, viewH);
    grad.addColorStop(0, pal.accent + '18');
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x + 50, 0);
    ctx.lineTo(x + 170, viewH);
    ctx.lineTo(x + 80, viewH);
    ctx.fill();
  }
  ctx.globalCompositeOperation = 'source-over';
}
