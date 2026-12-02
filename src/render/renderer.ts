import { TILE, VIEW_H, VIEW_W } from '../core/constants';
import type { GameState, Projectile, ZoneId } from '../core/types';
import { gateOpen } from '../sim/collision';
import { getRoom } from '../world/world';
import { T } from '../world/tiles';
import { img } from './assets';
import { drawBackground } from './background';
import { drawProps } from './props';
import { PALETTES } from './palette';
import { Particles } from './particles';
import { drawEnemy, drawPlayer } from './sprites';
import { buildTileLayer, type TileLayer } from './tiles';
import { layerScale, visibleTileRange, type TileRange } from './view';

export interface Camera { x: number; y: number }

/** Rendu complet d'une image de jeu sur le canevas. */
export class Renderer {
  readonly particles = new Particles();
  private layer: TileLayer | null = null;
  cam: Camera = { x: 0, y: 0 };
  private roomId = '';
  /** Facteur d'échelle monde → pixels écran. */
  scale = 1;
  viewW = VIEW_W;
  viewH = VIEW_H;
  quality = 1;
  private range: TileRange = { x0: 0, x1: 0, y0: 0, y1: 0 };

  constructor(private ctx: CanvasRenderingContext2D) {}

  resize(width: number, height: number): void {
    // Couverture : la vue de 480×272 remplit l'écran (on recadre l'excédent).
    this.scale = Math.max(width / VIEW_W, height / VIEW_H);
    this.viewW = width / this.scale;
    this.viewH = height / this.scale;
    this.layer = null;
  }

  private ensureLayer(g: GameState): TileLayer {
    const room = getRoom(g.roomId);
    const key = `${g.roomId}:${g.progress.broken[g.roomId]?.length ?? 0}:${this.scale.toFixed(2)}:${this.quality.toFixed(2)}`;
    if (!this.layer || this.layer.key !== key) {
      const s = layerScale(this.scale, this.quality, room.w * TILE, room.h * TILE);
      this.layer = buildTileLayer(room.def.zone, room.w, room.h, g.tiles, s);
      this.layer.key = key;
    }
    return this.layer;
  }

  /** Caméra : suit Lio avec anticipation, bornée à la salle. */
  updateCamera(g: GameState, snap = false): void {
    const room = getRoom(g.roomId);
    const p = g.player;
    const W = room.w * TILE;
    const H = room.h * TILE;
    const lookX = p.facing * 28 + p.vx * 6;
    const tx = p.x + p.w / 2 + lookX - this.viewW / 2;
    const ty = p.y + p.h / 2 - this.viewH * 0.55 + (p.vy > 4 ? 30 : 0);
    const clampX = (v: number): number => (W <= this.viewW ? (W - this.viewW) / 2 : Math.max(0, Math.min(W - this.viewW, v)));
    const clampY = (v: number): number => (H <= this.viewH ? (H - this.viewH) / 2 : Math.max(0, Math.min(H - this.viewH, v)));
    if (snap || this.roomId !== g.roomId) {
      this.cam.x = clampX(tx);
      this.cam.y = clampY(ty);
      this.roomId = g.roomId;
      this.particles.clear();
      return;
    }
    this.cam.x = clampX(this.cam.x + (tx - this.cam.x) * 0.12);
    this.cam.y = clampY(this.cam.y + (ty - this.cam.y) * 0.1);
  }

  draw(g: GameState, time: number): void {
    const ctx = this.ctx;
    const room = getRoom(g.roomId);
    const zone = room.def.zone;
    const pal = PALETTES[zone];
    this.particles.onEvents(g.events, zone);
    this.particles.ambient(zone, this.cam.x, this.cam.y, this.viewW, this.viewH, g.frame);
    this.particles.update();

    const shake = g.shake > 0 ? Math.min(6, g.shake * 0.4) : 0;
    const sx = shake ? (Math.sin(time * 1.7) * shake) : 0;
    const sy = shake ? (Math.cos(time * 2.3) * shake) : 0;
    ctx.setTransform(this.scale, 0, 0, this.scale, 0, 0);
    ctx.imageSmoothingEnabled = true;
    drawBackground(ctx, zone, this.cam, this.viewW, this.viewH, room.w * TILE, room.h * TILE, time);

    ctx.save();
    ctx.translate(Math.round((-this.cam.x + sx) * this.scale) / this.scale, Math.round((-this.cam.y + sy) * this.scale) / this.scale);
    const layer = this.ensureLayer(g);
    // Seule la partie visible de la couche de tuiles est copiée (culling).
    this.drawTileLayer(layer, room.w, room.h);
    this.drawDynamicTiles(g, zone, time);
    drawProps(ctx, g, time);
    for (const e of g.enemies) drawEnemy(ctx, e, time);
    if (g.mode !== 'dead' || g.modeTimer < 20) drawPlayer(ctx, g.player, time);
    this.drawProjectiles(g.projectiles, time, zone);
    this.particles.draw(ctx);
    if (g.player.echoFlash > 0) this.drawEcho(g);
    ctx.restore();

    this.drawLighting(g, pal.darkness, pal.accent, time);
    if (g.transitionFade > 0) {
      ctx.fillStyle = `rgba(6,6,12,${g.transitionFade / 10})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    if (g.player.hazardTimer > 0) {
      const t = g.player.hazardTimer;
      const a = t > 12 ? (28 - t) / 16 : t / 12;
      ctx.fillStyle = `rgba(6,6,12,${Math.max(0, a)})`;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
  }

  /** Copie seulement la partie visible de la couche de tuiles pré-rendue (culling). */
  private drawTileLayer(layer: TileLayer, roomW: number, roomH: number): void {
    const r = visibleTileRange(this.cam.x, this.cam.y, this.viewW, this.viewH, roomW, roomH, 1, this.range);
    const x = r.x0 * TILE;
    const y = r.y0 * TILE;
    const w = (r.x1 + 1) * TILE - x;
    const h = (r.y1 + 1) * TILE - y;
    if (w <= 0 || h <= 0) return;
    const ls = layer.scale;
    const sw = Math.min(w * ls, layer.canvas.width - x * ls);
    const sh = Math.min(h * ls, layer.canvas.height - y * ls);
    this.ctx.drawImage(layer.canvas, x * ls, y * ls, sw, sh, x, y, sw / ls, sh / ls);
  }

  private drawDynamicTiles(g: GameState, zone: ZoneId, time: number): void {
    const ctx = this.ctx;
    const room = getRoom(g.roomId);
    const pal = PALETTES[zone];
    const { x0, x1, y0, y1 } = visibleTileRange(this.cam.x, this.cam.y, this.viewW, this.viewH, room.w, room.h, 1, this.range);
    const open = gateOpen(g);
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const t = g.tiles[y * room.w + x];
        const px = x * TILE;
        const py = y * TILE;
        if (t === T.Water) {
          const top = g.tiles[(y - 1) * room.w + x] !== T.Water;
          const wave = Math.sin(time / 14 + x * 0.9) * 1.5;
          ctx.fillStyle = pal.liquid;
          ctx.globalAlpha = 0.85;
          ctx.fillRect(px, py + (top ? 4 + wave : 0), TILE, TILE - (top ? 4 + wave : 0));
          if (top) {
            ctx.globalAlpha = 0.9;
            ctx.fillStyle = pal.liquidGlow;
            ctx.fillRect(px, py + 3 + wave, TILE, 1.5);
          }
          ctx.globalAlpha = 1;
          ctx.globalCompositeOperation = 'lighter';
          ctx.fillStyle = pal.liquidGlow + '22';
          ctx.fillRect(px, py - 8, TILE, 12);
          ctx.globalCompositeOperation = 'source-over';
        } else if (t === T.Lock && g.bossActive) {
          ctx.fillStyle = '#1a1420';
          ctx.fillRect(px + 2, py, TILE - 4, TILE);
          ctx.fillStyle = '#c9873a';
          for (let k = 0; k < 3; k++) ctx.fillRect(px + 3 + k * 4, py, 2, TILE);
          ctx.fillStyle = '#46e0d0';
          ctx.globalAlpha = 0.4 + Math.sin(time / 10) * 0.2;
          ctx.fillRect(px + 2, py + 6, TILE - 4, 2);
          ctx.globalAlpha = 1;
        } else if (t === T.Gate && !open) {
          ctx.fillStyle = '#2a2232';
          ctx.fillRect(px, py, TILE, TILE);
          ctx.fillStyle = '#c9873a';
          ctx.fillRect(px, py + TILE - 4, TILE, 3);
          ctx.fillStyle = '#ffd77a';
          ctx.globalAlpha = 0.5 + Math.sin(time / 20 + x) * 0.3;
          ctx.beginPath();
          ctx.arc(px + 8, py + 8, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.globalAlpha = 1;
        }
      }
    }
  }

  private drawProjectiles(list: Projectile[], time: number, zone: ZoneId): void {
    const ctx = this.ctx;
    for (const p of list) {
      if (p.warn > 0) {
        // Avertissement au sol ou en hauteur.
        ctx.globalAlpha = 0.35 + Math.sin(time / 3) * 0.25;
        ctx.fillStyle = p.kind === 'molten' ? '#ff8a3a' : p.kind === 'root' ? '#46e0d0' : '#ffffff';
        if (p.kind === 'rock' || p.kind === 'bell') {
          ctx.fillRect(p.x - 8, this.findFloorY(p.x, p.y) - 3, 16, 3);
          ctx.globalAlpha = 0.5;
          drawFalling(ctx, p, time);
        } else if (p.kind === 'wave') {
          ctx.fillRect(Math.max(this.cam.x, Math.min(this.cam.x + this.viewW - 6, p.x - 3)), p.y - (p.h ?? 20), 6, p.h ?? 20);
        } else ctx.fillRect(p.x - (p.w ?? 12) / 2, p.y - 3, p.w ?? 12, 3);
        ctx.globalAlpha = 1;
        continue;
      }
      ctx.globalCompositeOperation = 'lighter';
      switch (p.kind) {
        case 'orb':
        case 'spore':
        case 'water':
        case 'silence':
        case 'ember': {
          const col = p.kind === 'spore' ? '#7affd8' : p.kind === 'water' ? '#8fd8ff' : p.kind === 'silence' ? '#c8ccd6' : p.kind === 'ember' ? '#ff8a3a' : '#9effef';
          const g = ctx.createRadialGradient(p.x, p.y, 0, p.x, p.y, p.r * 2.6);
          g.addColorStop(0, '#ffffff');
          g.addColorStop(0.35, col);
          g.addColorStop(1, 'transparent');
          ctx.fillStyle = g;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r * 2.6, 0, Math.PI * 2);
          ctx.fill();
          break;
        }
        case 'wave': {
          const w = p.w ?? 16;
          const h = p.h ?? 14;
          ctx.fillStyle = zone === 'beffroi' ? '#c8ccd6aa' : '#ffcf7aaa';
          ctx.beginPath();
          ctx.moveTo(p.x - w / 2, p.y);
          ctx.quadraticCurveTo(p.x, p.y - h * 1.4, p.x + w / 2, p.y);
          ctx.fill();
          ctx.strokeStyle = '#ffffff';
          ctx.lineWidth = 1;
          ctx.stroke();
          break;
        }
        case 'root':
          ctx.globalCompositeOperation = 'source-over';
          ctx.fillStyle = '#2a5a4a';
          ctx.beginPath();
          ctx.moveTo(p.x - 7, p.y);
          ctx.lineTo(p.x - 2, p.y - (p.h ?? 40));
          ctx.lineTo(p.x + 3, p.y - (p.h ?? 40) * 0.8);
          ctx.lineTo(p.x + 7, p.y);
          ctx.fill();
          ctx.strokeStyle = '#46e0d0';
          ctx.stroke();
          break;
        case 'molten':
          ctx.fillStyle = '#ff7a1a';
          ctx.fillRect(p.x - (p.w ?? 30) / 2, p.y - 6, p.w ?? 30, 6);
          ctx.fillStyle = '#ffe07a';
          ctx.fillRect(p.x - (p.w ?? 30) / 2 + 2, p.y - 6 + Math.sin(time / 6) * 1, (p.w ?? 30) - 4, 2);
          break;
        case 'rock':
        case 'bell':
          ctx.globalCompositeOperation = 'source-over';
          drawFalling(ctx, p, time);
          break;
      }
      ctx.globalCompositeOperation = 'source-over';
    }
  }

  private findFloorY(x: number, y: number): number {
    const room = getRoom(this.roomId);
    const tx = Math.floor(x / TILE);
    for (let ty = Math.max(0, Math.floor(y / TILE)); ty < room.h; ty++) {
      const t = room.tiles[ty * room.w + tx];
      if (t === T.Solid || t === T.OneWay) return ty * TILE;
    }
    return room.h * TILE;
  }

  private drawEcho(g: GameState): void {
    const ctx = this.ctx;
    const p = g.player;
    const k = 1 - p.echoFlash / 24;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const r = 52 * (0.3 + k * 0.8);
    const grad = ctx.createRadialGradient(p.x + p.w / 2, p.y + p.h / 2, r * 0.6, p.x + p.w / 2, p.y + p.h / 2, r);
    grad.addColorStop(0, 'transparent');
    grad.addColorStop(0.8, `rgba(70,224,208,${0.35 * (1 - k)})`);
    grad.addColorStop(1, 'transparent');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x + p.w / 2, p.y + p.h / 2, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  /** Obscurité de zone percée par la lumière de Lio et des sources lumineuses. */
  private drawLighting(g: GameState, darkness: number, accent: string, time: number): void {
    const ctx = this.ctx;
    const p = g.player;
    const px = p.x + p.w / 2 - this.cam.x;
    const py = p.y + p.h / 2 - this.cam.y;
    if (darkness > 0.02) {
      // Lumière large : sur un téléphone, la salle autour de Lio reste lisible.
      const r = 260 + Math.sin(time / 30) * 4;
      const grad = ctx.createRadialGradient(px, py, 60, px, py, r);
      grad.addColorStop(0, 'rgba(6,5,14,0)');
      grad.addColorStop(1, `rgba(6,5,14,${darkness})`);
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, this.viewW, this.viewH);
    }
    // Halo chaud autour du Diapason.
    ctx.globalCompositeOperation = 'lighter';
    const halo = ctx.createRadialGradient(px, py, 0, px, py, 70);
    halo.addColorStop(0, accent + '30');
    halo.addColorStop(1, 'transparent');
    ctx.fillStyle = halo;
    ctx.fillRect(px - 70, py - 70, 140, 140);
    ctx.globalCompositeOperation = 'source-over';
    // Vignette cinéma.
    const v = ctx.createRadialGradient(this.viewW / 2, this.viewH / 2, this.viewH * 0.55, this.viewW / 2, this.viewH / 2, this.viewW * 0.8);
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,0,0.35)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, this.viewW, this.viewH);
  }
}

function drawFalling(ctx: CanvasRenderingContext2D, p: Projectile, time: number): void {
  if (p.kind === 'bell') {
    const bell = img('o_cloche_eteinte');
    if (bell) {
      ctx.drawImage(bell, p.x - 12, p.y - 14, 24, 24);
      return;
    }
    ctx.fillStyle = '#8a8f98';
    ctx.beginPath();
    ctx.moveTo(p.x - 9, p.y + 8);
    ctx.quadraticCurveTo(p.x - 8, p.y - 10, p.x, p.y - 10);
    ctx.quadraticCurveTo(p.x + 8, p.y - 10, p.x + 9, p.y + 8);
    ctx.fill();
    return;
  }
  ctx.save();
  ctx.translate(p.x, p.y);
  ctx.rotate(time / 10);
  ctx.fillStyle = '#5a4030';
  ctx.beginPath();
  ctx.moveTo(-7, -3);
  ctx.lineTo(-2, -7);
  ctx.lineTo(6, -4);
  ctx.lineTo(7, 4);
  ctx.lineTo(-3, 7);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = '#1a1010';
  ctx.stroke();
  ctx.restore();
}
