import type { GameEvent, ZoneId } from '../core/types';
import { PALETTES } from './palette';

/** Particules purement visuelles (hors simulation), réservées en pool. */
interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  gravity: number;
  kind: 'dot' | 'ring' | 'spark' | 'glow' | 'note';
  additive: boolean;
}

const MAX = 600;

export class Particles {
  private list: Particle[] = [];
  private seed = 1;
  /** Qualité réduite sur petits appareils. */
  density = 1;

  private rnd(): number {
    this.seed = (this.seed * 16807) % 2147483647;
    return this.seed / 2147483647;
  }

  add(p: Partial<Particle> & { x: number; y: number }): void {
    if (this.list.length >= MAX * this.density) return;
    this.list.push({ vx: 0, vy: 0, life: 30, size: 2, color: '#fff', gravity: 0, kind: 'dot', additive: true, ...p, max: p.life ?? 30 });
  }

  burst(x: number, y: number, n: number, color: string, speed: number, opts: Partial<Particle> = {}): void {
    const count = Math.ceil(n * this.density);
    for (let i = 0; i < count; i++) {
      const a = this.rnd() * Math.PI * 2;
      const s = speed * (0.4 + this.rnd() * 0.8);
      this.add({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s, life: 20 + this.rnd() * 25, size: 1 + this.rnd() * 2, color, ...opts });
    }
  }

  ring(x: number, y: number, color: string, radius: number, life = 24): void {
    this.add({ x, y, kind: 'ring', size: radius, life, color });
  }

  /** Réagit aux événements de la simulation. */
  onEvents(events: GameEvent[], zone: ZoneId): void {
    const pal = PALETTES[zone];
    for (const e of events) {
      switch (e.type) {
        case 'land':
        case 'jump':
          for (let i = 0; i < 6 * this.density; i++) this.add({ x: e.x + (this.rnd() - 0.5) * 10, y: e.y, vx: (this.rnd() - 0.5) * 1.6, vy: -this.rnd() * 0.8, life: 22, size: 2, color: pal.rockLight, additive: false });
          break;
        case 'airjump':
          this.ring(e.x, e.y, '#ffe9a8', 10, 18);
          this.burst(e.x, e.y, 8, '#ffe9a8', 1.6);
          break;
        case 'walljump':
          this.burst(e.x, e.y, 6, pal.rockLight, 1.4, { additive: false });
          break;
        case 'dash':
          this.burst(e.x, e.y, 10, '#ffcf7a', 1.2);
          break;
        case 'hit':
        case 'boss_hit':
          this.burst(e.x, e.y, 12, '#9effef', 3.2, { kind: 'spark' });
          this.ring(e.x, e.y, '#ffffff', 12, 12);
          break;
        case 'clang':
          this.burst(e.x, e.y, 8, '#ffd27a', 2.6, { kind: 'spark' });
          break;
        case 'kill':
          this.burst(e.x, e.y, 22, '#9aa0a8', 2.4, { additive: false, gravity: 0.08 });
          this.burst(e.x, e.y, 10, '#46e0d0', 1.5, { kind: 'glow' });
          break;
        case 'hurt':
          this.burst(e.x, e.y, 14, '#ff6a6a', 2.4, { kind: 'spark' });
          break;
        case 'echo':
          for (let i = 0; i < 3; i++) this.add({ x: e.x, y: e.y, kind: 'ring', size: 52 + i * 6, life: 26 + i * 6, color: i === 1 ? '#ffffff' : '#46e0d0' });
          break;
        case 'break':
          this.burst(e.x, e.y, 14, '#c8ccd6', 2.6, { additive: false, gravity: 0.15 });
          break;
        case 'slam':
          this.burst(e.x, e.y, 16, pal.rockLight, 2.6, { additive: false, gravity: 0.1 });
          this.ring(e.x, e.y, pal.lipGlow, 20, 16);
          break;
        case 'pickup_note':
          this.burst(e.x, e.y, 5, '#46e0d0', 1.2, { kind: 'glow' });
          break;
        case 'pickup_item':
        case 'ability':
        case 'chest':
          this.burst(e.x, e.y, 30, '#ffd77a', 3, { kind: 'glow' });
          this.ring(e.x, e.y, '#ffd77a', 40, 40);
          break;
        case 'heal':
          this.burst(e.x, e.y + 10, 16, '#ffd27a', 1.4, { kind: 'glow', gravity: -0.05 });
          break;
        case 'rest':
          for (let i = 0; i < 4; i++) this.add({ x: e.x, y: e.y - 20, kind: 'ring', size: 30 + i * 18, life: 40 + i * 10, color: '#ffc46b' });
          break;
        case 'boss_die':
          for (let i = 0; i < 5; i++) this.add({ x: e.x, y: e.y, kind: 'ring', size: 40 + i * 30, life: 50 + i * 12, color: '#ffffff' });
          this.burst(e.x, e.y, 60, '#ffd77a', 4, { kind: 'glow' });
          break;
        case 'die':
          this.burst(e.x, e.y, 40, '#9aa0a8', 2, { additive: false, gravity: -0.02 });
          break;
        case 'shoot':
          this.burst(e.x, e.y, 4, '#ffffff', 1);
          break;
        default:
          break;
      }
    }
  }

  /** Particules d'ambiance de la zone, autour de la caméra. */
  ambient(zone: ZoneId, camX: number, camY: number, viewW: number, viewH: number, frame: number): void {
    const pal = PALETTES[zone];
    if (frame % Math.max(1, Math.round(4 / this.density)) !== 0) return;
    const x = camX + this.rnd() * viewW;
    const y = camY + this.rnd() * viewH;
    switch (pal.mote) {
      case 'dust':
        this.add({ x, y, vx: 0.15, vy: -0.05, life: 160, size: 1.2, color: '#ffcf6a', kind: 'glow' });
        break;
      case 'spore':
        this.add({ x, y, vx: (this.rnd() - 0.5) * 0.2, vy: -0.2, life: 200, size: 1.6, color: this.rnd() > 0.5 ? '#46e0d0' : '#b07aff', kind: 'glow' });
        break;
      case 'bubble':
        this.add({ x, y: camY + viewH, vx: 0, vy: -0.5, life: 220, size: 1.5, color: '#a8e8ff', kind: 'ring' });
        break;
      case 'ember':
        this.add({ x, y: camY + viewH, vx: (this.rnd() - 0.5) * 0.4, vy: -0.7, life: 200, size: 1.4, color: '#ff9a4a', kind: 'glow' });
        break;
      case 'sparkle':
        this.add({ x, y, vx: 0.2, vy: 0.05, life: 120, size: 1.4, color: '#fff4c0', kind: 'glow' });
        break;
      case 'ash':
        this.add({ x, y, vx: 0.1, vy: 0.15, life: 200, size: 1.1, color: '#c8c0b0', kind: 'dot', additive: false });
        break;
    }
  }

  update(): void {
    for (const p of this.list) {
      p.life--;
      p.vy += p.gravity;
      p.x += p.vx;
      p.y += p.vy;
      if (p.kind === 'spark' || p.kind === 'dot') {
        p.vx *= 0.94;
        p.vy *= p.gravity ? 1 : 0.94;
      }
    }
    this.list = this.list.filter((p) => p.life > 0);
  }

  draw(ctx: CanvasRenderingContext2D): void {
    for (const p of this.list) {
      const k = p.life / p.max;
      ctx.globalCompositeOperation = p.additive ? 'lighter' : 'source-over';
      ctx.globalAlpha = Math.min(1, k * 1.5);
      if (p.kind === 'ring') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = 2 * k + 0.5;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (1 - k * 0.7), 0, Math.PI * 2);
        ctx.stroke();
      } else if (p.kind === 'spark') {
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.size;
        ctx.beginPath();
        ctx.moveTo(p.x, p.y);
        ctx.lineTo(p.x - p.vx * 3, p.y - p.vy * 3);
        ctx.stroke();
      } else if (p.kind === 'glow') {
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.6 + k * 0.6), 0, Math.PI * 2);
        ctx.fill();
        ctx.globalAlpha *= 0.3;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 3, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = p.color;
        ctx.fillRect(p.x - p.size / 2, p.y - p.size / 2, p.size, p.size);
      }
    }
    ctx.globalAlpha = 1;
    ctx.globalCompositeOperation = 'source-over';
  }

  clear(): void {
    this.list = [];
  }
}
