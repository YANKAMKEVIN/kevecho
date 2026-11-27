import { TILE } from '../core/constants';
import type { ZoneId } from '../core/types';
import { T } from '../world/tiles';
import { img } from './assets';
import { PALETTES } from './palette';

/**
 * Pré-rendu des tuiles d'une salle dans un canevas hors écran
 * (texture peinte + liserés, contours encrés, ombrage), refait seulement
 * quand une tuile change. Les éléments animés (eau, herses, porte) sont
 * dessinés à part à chaque image.
 */
export interface TileLayer {
  canvas: HTMLCanvasElement;
  scale: number;
  key: string;
}

function hash(x: number, y: number): number {
  let h = (x * 374761393 + y * 668265263) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

const patternCache = new Map<string, HTMLCanvasElement>();

/** Texture de roche procédurale (si l'image peinte manque). */
function proceduralTexture(zone: ZoneId): HTMLCanvasElement {
  const hit = patternCache.get(zone);
  if (hit) return hit;
  const pal = PALETTES[zone];
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.fillStyle = pal.rock;
  ctx.fillRect(0, 0, size, size);
  for (let i = 0; i < 70; i++) {
    const x = hash(i, 1) * size;
    const y = hash(i, 2) * size;
    const r = 6 + hash(i, 3) * 18;
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    const light = hash(i, 4) > 0.5;
    g.addColorStop(0, light ? pal.rockLight + '33' : pal.rockDark + '55');
    g.addColorStop(1, 'transparent');
    ctx.fillStyle = g;
    for (const dx of [-size, 0, size]) for (const dy of [-size, 0, size]) {
      ctx.save();
      ctx.translate(dx, dy);
      ctx.beginPath();
      ctx.arc(x, y, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }
  ctx.strokeStyle = pal.rockDark + '88';
  ctx.lineWidth = 1.2;
  for (let i = 0; i < 14; i++) {
    ctx.beginPath();
    let x = hash(i, 9) * size;
    let y = hash(i, 10) * size;
    ctx.moveTo(x, y);
    for (let k = 0; k < 4; k++) {
      x += (hash(i, k + 20) - 0.5) * 30;
      y += (hash(i, k + 30) - 0.5) * 30;
      ctx.lineTo(x, y);
    }
    ctx.stroke();
  }
  patternCache.set(zone, c);
  return c;
}

function textureFor(zone: ZoneId): CanvasImageSource {
  return img(`tex_${zone}`) ?? proceduralTexture(zone);
}

export function buildTileLayer(zone: ZoneId, w: number, h: number, tiles: number[], scale: number): TileLayer {
  const pal = PALETTES[zone];
  const c = document.createElement('canvas');
  c.width = Math.ceil(w * TILE * scale);
  c.height = Math.ceil(h * TILE * scale);
  const ctx = c.getContext('2d') as CanvasRenderingContext2D;
  ctx.scale(scale, scale);
  const at = (x: number, y: number): number => (x < 0 || y < 0 || x >= w || y >= h ? T.Solid : (tiles[y * w + x] ?? 0));
  const solid = (t: number): boolean => t === T.Solid;

  // 1) Remplissage texturé de la roche, avec un léger assombrissement en profondeur.
  const tex = textureFor(zone);
  const pattern = ctx.createPattern(tex as CanvasImageSource, 'repeat');
  ctx.save();
  ctx.beginPath();
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (solid(at(x, y))) ctx.rect(x * TILE, y * TILE, TILE + 0.5, TILE + 0.5);
  ctx.clip();
  if (pattern) {
    const texScale = img(`tex_${zone}`) ? 96 / (tex as HTMLImageElement).width : 0.75;
    pattern.setTransform(new DOMMatrix().scale(texScale, texScale));
    ctx.fillStyle = pattern;
  } else ctx.fillStyle = pal.rock;
  ctx.fillRect(0, 0, w * TILE, h * TILE);
  // Ombre intérieure : la roche s'assombrit loin des surfaces.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(at(x, y))) continue;
      let depth = 0;
      for (let d = 1; d <= 3; d++) {
        if (solid(at(x, y - d)) && solid(at(x, y + d)) && solid(at(x - d, y)) && solid(at(x + d, y))) depth = d;
        else break;
      }
      if (depth > 0) {
        ctx.fillStyle = `rgba(8,6,14,${0.18 * depth})`;
        ctx.fillRect(x * TILE, y * TILE, TILE + 0.5, TILE + 0.5);
      }
    }
  }
  ctx.restore();

  // 2) Contours encrés et liserés sur les faces exposées.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!solid(at(x, y))) continue;
      const px = x * TILE;
      const py = y * TILE;
      const up = !solid(at(x, y - 1));
      const down = !solid(at(x, y + 1));
      const left = !solid(at(x - 1, y));
      const right = !solid(at(x + 1, y));
      ctx.fillStyle = pal.rockDark;
      if (down) ctx.fillRect(px, py + TILE - 3, TILE, 3);
      if (left) ctx.fillRect(px, py, 2, TILE);
      if (right) ctx.fillRect(px + TILE - 2, py, 2, TILE);
      if (up) {
        // Liseré de surface (mousse, cristaux, poussière d'or…) irrégulier.
        ctx.fillStyle = pal.rockDark;
        ctx.fillRect(px, py, TILE, 2);
        const lipH = 3 + Math.floor(hash(x, y) * 3);
        ctx.fillStyle = pal.lip;
        ctx.fillRect(px, py + 1, TILE, lipH - 1);
        ctx.fillStyle = pal.lipGlow + '99';
        ctx.fillRect(px, py + 1, TILE, 1);
        // Touffes / éclats qui dépassent.
        const tufts = 1 + Math.floor(hash(x + 7, y) * 3);
        for (let k = 0; k < tufts; k++) {
          const tx = px + 2 + hash(x, y + k * 13) * (TILE - 4);
          const th = 2 + hash(x + k, y) * 5;
          ctx.fillStyle = k % 2 ? pal.lip : pal.lipGlow + 'cc';
          ctx.beginPath();
          ctx.moveTo(tx - 1.5, py + 1);
          ctx.lineTo(tx, py + 1 - th);
          ctx.lineTo(tx + 1.5, py + 1);
          ctx.fill();
        }
      }
      // Coins arrondis visuellement.
      if (up && left) {
        ctx.clearRect(px, py, 2, 2);
      }
      if (up && right) {
        ctx.clearRect(px + TILE - 2, py, 2, 2);
      }
    }
  }

  // 3) Éléments statiques : plateformes, pics, cristaux, sol fissuré.
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const t = at(x, y);
      const px = x * TILE;
      const py = y * TILE;
      if (t === T.OneWay) drawPlank(ctx, zone, px, py, at(x - 1, y) !== T.OneWay, at(x + 1, y) !== T.OneWay);
      else if (t === T.Spike) drawSpikes(ctx, px, py, x);
      else if (t === T.Crystal) drawCrystal(ctx, px, py, x, y);
      else if (t === T.Cracked) drawCracked(ctx, zone, px, py, x, y);
      else if (t === T.Breakable) drawCracked(ctx, zone, px, py, x, y);
    }
  }
  return { canvas: c, scale, key: '' };
}

function drawPlank(ctx: CanvasRenderingContext2D, zone: ZoneId, px: number, py: number, capL: boolean, capR: boolean): void {
  const pal = PALETTES[zone];
  const wood = zone === 'beffroi' ? '#e8c87a' : zone === 'fonge' ? '#3fbfb0' : zone === 'aqueduc' ? '#6f8fa8' : zone === 'fonderie' ? '#7a4a2a' : '#8a5a32';
  ctx.fillStyle = pal.rockDark;
  ctx.fillRect(px, py, TILE, 6);
  ctx.fillStyle = wood;
  ctx.fillRect(px, py + 1, TILE, 4);
  ctx.fillStyle = '#ffffff30';
  ctx.fillRect(px, py + 1, TILE, 1);
  ctx.fillStyle = pal.rockDark;
  ctx.fillRect(px + 7, py + 1, 1, 4);
  if (capL) {
    ctx.fillRect(px, py, 2, 6);
    ctx.fillRect(px + 2, py + 6, 2, 4);
  }
  if (capR) {
    ctx.fillRect(px + TILE - 2, py, 2, 6);
    ctx.fillRect(px + TILE - 4, py + 6, 2, 4);
  }
}

function drawSpikes(ctx: CanvasRenderingContext2D, px: number, py: number, x: number): void {
  for (let k = 0; k < 3; k++) {
    const bx = px + k * 5.3;
    const hgt = 9 + hash(x, k) * 5;
    ctx.fillStyle = '#2a2a36';
    ctx.beginPath();
    ctx.moveTo(bx - 0.5, py + TILE);
    ctx.lineTo(bx + 2.7, py + TILE - hgt - 1);
    ctx.lineTo(bx + 5.8, py + TILE);
    ctx.fill();
    ctx.fillStyle = '#b8bcc8';
    ctx.beginPath();
    ctx.moveTo(bx + 0.8, py + TILE);
    ctx.lineTo(bx + 2.7, py + TILE - hgt);
    ctx.lineTo(bx + 3.6, py + TILE);
    ctx.fill();
  }
}

function drawCrystal(ctx: CanvasRenderingContext2D, px: number, py: number, x: number, y: number): void {
  ctx.fillStyle = '#4a4e5a';
  ctx.fillRect(px, py, TILE, TILE);
  for (let k = 0; k < 3; k++) {
    const cx = px + 3 + hash(x + k, y) * 10;
    const hgt = 8 + hash(x, y + k) * 8;
    ctx.fillStyle = k === 1 ? '#c8ccd6' : '#8a8f98';
    ctx.beginPath();
    ctx.moveTo(cx - 3, py + TILE);
    ctx.lineTo(cx, py + TILE - hgt);
    ctx.lineTo(cx + 3, py + TILE);
    ctx.fill();
  }
  ctx.strokeStyle = '#1a1c24';
  ctx.lineWidth = 1;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
  ctx.fillStyle = '#e8ecf4aa';
  ctx.fillRect(px + 3, py + 3, 2, 2);
}

function drawCracked(ctx: CanvasRenderingContext2D, zone: ZoneId, px: number, py: number, x: number, y: number): void {
  const pal = PALETTES[zone];
  ctx.fillStyle = pal.rockLight;
  ctx.fillRect(px, py, TILE, TILE);
  ctx.fillStyle = pal.rock;
  ctx.fillRect(px + 1, py + 1, TILE - 2, TILE - 2);
  ctx.strokeStyle = pal.rockDark;
  ctx.lineWidth = 1.4;
  ctx.beginPath();
  const sx = px + 3 + hash(x, y) * 10;
  ctx.moveTo(sx, py);
  ctx.lineTo(sx + (hash(x, y + 1) - 0.5) * 8, py + 6);
  ctx.lineTo(sx + (hash(x + 1, y) - 0.5) * 10, py + 11);
  ctx.lineTo(sx + (hash(x + 2, y) - 0.5) * 6, py + TILE);
  ctx.moveTo(px, py + 8);
  ctx.lineTo(sx, py + 7);
  ctx.stroke();
  ctx.strokeStyle = pal.rockDark;
  ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}
