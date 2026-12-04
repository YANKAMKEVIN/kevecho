import { CELL_H, CELL_W, COMBAT } from '../core/constants';
import type { GameState } from '../core/types';
import { BOSS_STATS } from '../sim/bosses';
import { ZONE_NAMES } from '../sim/content';
import { allRooms, getRoom } from '../world/world';
import { img } from './assets';
import { PALETTES } from './palette';
import { MARK } from './marks';

/** Teintes de l'instrument (voir src/skin/phosphore.css) et lettrage du HUD. */
const GLASS = 'rgba(7,9,12,0.86)';
const PHOS = '#ffb000';
const PHOS_REST = '#b07a00';
const DIM = '#3a2a00';
const ICE = '#d8dee6';
const MONO = '"Share Tech Mono", ui-monospace, monospace';
/** Polices du HUD, construites une fois (aucune chaîne créée par image). */
const FONT = { s8: `8px ${MONO}`, s9: `9px ${MONO}`, s10: `10px ${MONO}`, s17: `17px ${MONO}`, s19: `19px ${MONO}` } as const;

function bellShape(ctx: CanvasRenderingContext2D, x: number, y: number, s: number): void {
  ctx.beginPath();
  ctx.moveTo(x - s * 0.55, y + s * 0.45);
  ctx.quadraticCurveTo(x - s * 0.5, y - s * 0.55, x, y - s * 0.55);
  ctx.quadraticCurveTo(x + s * 0.5, y - s * 0.55, x + s * 0.55, y + s * 0.45);
  ctx.closePath();
}

/** Interface en jeu dessinée sur le canevas (en pixels « vue »). */
export class Hud {
  private toast: { text: string; sub: string; t: number } | null = null;
  private lastZone = '';
  private shownHp = 0;

  roomEntered(g: GameState): void {
    const room = getRoom(g.roomId);
    if (room.def.zone !== this.lastZone) {
      this.lastZone = room.def.zone;
      const zone = ZONE_NAMES[room.def.zone] ?? '';
      this.toast = { text: zone, sub: room.def.name === zone ? '' : room.def.name, t: 0 };
    }
  }

  draw(ctx: CanvasRenderingContext2D, g: GameState, viewW: number, viewH: number, time: number): void {
    const p = g.player;
    // Cloches de vie.
    const max = g.progress.maxHp;
    if (this.shownHp > p.hp) this.shownHp = Math.max(p.hp, this.shownHp - 0.05);
    else this.shownHp = p.hp;
    const x0 = 14;
    const y0 = 16;
    // Jauge de résonance (cercle segmenté).
    ctx.save();
    ctx.translate(x0 + 12, y0 + 6);
    // Petite lunette : disque de verre cerclé, segments de phosphore.
    ctx.fillStyle = GLASS;
    ctx.beginPath();
    ctx.arc(0, 0, 13, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = DIM;
    ctx.lineWidth = 1;
    ctx.stroke();
    for (let i = 0; i < COMBAT.maxResonance; i++) {
      const a0 = -Math.PI / 2 + (i / COMBAT.maxResonance) * Math.PI * 2 + 0.06;
      const a1 = a0 + (Math.PI * 2) / COMBAT.maxResonance - 0.12;
      ctx.strokeStyle = i < p.resonance ? (p.resonance >= COMBAT.healCost ? MARK.resoReady : MARK.resoLow) : DIM;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, 10, a0, a1);
      ctx.stroke();
    }
    if (p.resonance >= COMBAT.healCost) {
      // Soin possible : un anneau en plus de la teinte (la couleur seule ne suffit pas).
      ctx.strokeStyle = MARK.resoReady;
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(0, 0, 13.5, 0, Math.PI * 2);
      ctx.stroke();
    }
    ctx.fillStyle = p.resonance >= COMBAT.healCost ? ICE : PHOS_REST;
    ctx.font = FONT.s8;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('♪', 0, 0.5);
    if (p.healTimer > 0) {
      ctx.strokeStyle = ICE;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(0, 0, 14.5, -Math.PI / 2, -Math.PI / 2 + (p.healTimer / COMBAT.healFrames) * Math.PI * 2);
      ctx.stroke();
    }
    ctx.restore();
    for (let i = 0; i < max; i++) {
      const bx = x0 + 34 + i * 13;
      const by = y0 + 4;
      const full = i < p.hp;
      const ghost = !full && i < this.shownHp;
      const swing = full && i === p.hp - 1 ? Math.sin(time / 20) * 0.12 : 0;
      ctx.save();
      ctx.translate(bx, by - 5);
      ctx.rotate(swing);
      ctx.translate(-bx, -(by - 5));
      // Cloche pleine : phosphore allumé ; perdue à l'instant : éclair givre ; vide : simple contour.
      bellShape(ctx, bx, by, 11);
      ctx.fillStyle = GLASS;
      ctx.fill();
      bellShape(ctx, bx, by, 9);
      ctx.fillStyle = full ? PHOS : ghost ? ICE : DIM;
      ctx.fill();
      if (!full && !ghost) {
        ctx.strokeStyle = PHOS_REST;
        ctx.lineWidth = 0.8;
        ctx.stroke();
      } else if (full) {
        ctx.fillStyle = '#fff0c4';
        ctx.fillRect(bx - 2.5, by - 3, 1.5, 4);
      }
      ctx.restore();
    }
    // Notes d'écho.
    ctx.save();
    ctx.font = FONT.s10;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    const ny = y0 + 22;
    const icon = img('o_note');
    if (icon) ctx.drawImage(icon, x0 + 30, ny - 6, 12, 12);
    else {
      ctx.fillStyle = PHOS;
      ctx.beginPath();
      ctx.arc(x0 + 36, ny, 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = ICE;
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 3;
    ctx.fillText(String(g.progress.notes), x0 + 46, ny + 0.5);
    ctx.restore();

    this.drawBossBar(ctx, g, viewW, viewH);
    this.drawToast(ctx, viewW, viewH);
    if (g.bossIntro > 0 && g.bossActive) this.drawBossIntro(ctx, g, viewW, viewH);
  }

  private drawBossBar(ctx: CanvasRenderingContext2D, g: GameState, viewW: number, viewH: number): void {
    const boss = g.enemies.find((e) => e.boss);
    if (!boss || !g.bossActive) return;
    const w = Math.min(300, viewW * 0.6);
    const x = (viewW - w) / 2;
    const y = viewH - 22;
    // Barre du gardien : verre, phosphore découpé en crans, équerres aux deux bouts.
    ctx.save();
    ctx.fillStyle = GLASS;
    ctx.fillRect(x - 4, y - 3, w + 8, 11);
    const k = Math.max(0, boss.hp / boss.maxHp);
    ctx.fillStyle = DIM;
    ctx.fillRect(x, y, w, 5);
    ctx.fillStyle = PHOS;
    ctx.fillRect(x, y, w * k, 5);
    ctx.fillStyle = GLASS;
    for (let cx = x + 9; cx < x + w; cx += 10) ctx.fillRect(cx, y, 1, 5);
    ctx.fillStyle = PHOS;
    ctx.fillRect(x - 4, y - 3, 1, 11);
    ctx.fillRect(x - 4, y - 3, 4, 1);
    ctx.fillRect(x - 4, y + 7, 4, 1);
    ctx.fillRect(x + w + 3, y - 3, 1, 11);
    ctx.fillRect(x + w, y - 3, 4, 1);
    ctx.fillRect(x + w, y + 7, 4, 1);
    ctx.font = FONT.s9;
    ctx.textAlign = 'center';
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 3;
    ctx.fillText(BOSS_STATS[g.bossActive].name.toUpperCase(), viewW / 2, y - 7);
    ctx.restore();
  }

  private drawToast(ctx: CanvasRenderingContext2D, viewW: number, viewH: number): void {
    const t = this.toast;
    if (!t) return;
    t.t++;
    const a = t.t < 30 ? t.t / 30 : t.t > 170 ? Math.max(0, 1 - (t.t - 170) / 40) : 1;
    if (t.t > 210) {
      this.toast = null;
      return;
    }
    ctx.save();
    ctx.globalAlpha = a;
    ctx.textAlign = 'center';
    // Nom de la zone, comme un relevé : lettrage de l'instrument, règle graduée qui s'ouvre.
    ctx.fillStyle = PHOS;
    ctx.shadowColor = '#000';
    ctx.shadowBlur = 8;
    ctx.font = FONT.s17;
    ctx.fillText(t.text.toUpperCase(), viewW / 2, viewH * 0.3);
    ctx.font = FONT.s10;
    ctx.fillStyle = ICE;
    ctx.fillText(t.sub, viewW / 2, viewH * 0.3 + 19);
    ctx.shadowBlur = 0;
    ctx.fillStyle = PHOS;
    const half = 70 * a;
    ctx.fillRect(viewW / 2 - half, viewH * 0.3 + 6, half * 2, 1);
    for (let tx = -half; tx <= half; tx += 10) ctx.fillRect(viewW / 2 + tx, viewH * 0.3 + 4, 1, 2);
    ctx.restore();
  }

  private drawBossIntro(ctx: CanvasRenderingContext2D, g: GameState, viewW: number, viewH: number): void {
    if (!g.bossActive) return;
    const s = BOSS_STATS[g.bossActive];
    const t = 150 - g.bossIntro;
    const a = t < 20 ? t / 20 : g.bossIntro < 30 ? g.bossIntro / 30 : 1;
    ctx.save();
    ctx.globalAlpha = a;
    ctx.fillStyle = GLASS;
    ctx.fillRect(0, viewH * 0.62, viewW, 46);
    ctx.fillStyle = PHOS;
    ctx.fillRect(0, viewH * 0.62, viewW, 1);
    ctx.fillRect(0, viewH * 0.62 + 45, viewW, 1);
    ctx.textAlign = 'center';
    ctx.font = FONT.s10;
    ctx.fillStyle = ICE;
    ctx.fillText(s.title.toUpperCase(), viewW / 2, viewH * 0.62 + 14);
    ctx.font = FONT.s19;
    ctx.fillStyle = PHOS;
    ctx.fillText(s.name.toUpperCase(), viewW / 2, viewH * 0.62 + 36);
    ctx.restore();
  }
}

/** Carte du monde : salles visitées (ou toutes avec la Lanterne). */
export function drawMap(ctx: CanvasRenderingContext2D, g: GameState, w: number, h: number, time: number): void {
  const rooms = allRooms();
  let minX = Infinity;
  let minY = Infinity;
  let maxX = -Infinity;
  let maxY = -Infinity;
  for (const r of rooms) {
    minX = Math.min(minX, r.gx);
    minY = Math.min(minY, r.gy);
    maxX = Math.max(maxX, r.gx + r.cw);
    maxY = Math.max(maxY, r.gy + r.ch);
  }
  const cellW = Math.min((w - 40) / (maxX - minX), ((h - 70) / (maxY - minY)) * (CELL_W / CELL_H));
  const cellH = cellW * (CELL_H / CELL_W);
  const ox = (w - cellW * (maxX - minX)) / 2;
  const oy = 46 + (h - 70 - cellH * (maxY - minY)) / 2;
  const reveal = !!g.progress.shop.lanterne;
  for (const r of rooms) {
    const visited = !!g.progress.visited[r.id];
    if (!visited && !reveal) continue;
    const x = ox + (r.gx - minX) * cellW;
    const y = oy + (r.gy - minY) * cellH;
    const pal = PALETTES[r.zone];
    ctx.fillStyle = visited ? pal.rock : 'rgba(80,80,100,0.35)';
    ctx.strokeStyle = visited ? pal.lip : '#55556a';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.roundRect(x + 2, y + 2, r.cw * cellW - 4, r.ch * cellH - 4, 4);
    ctx.fill();
    ctx.stroke();
    const room = getRoom(r.id);
    const icon = (ch: string, color: string, size: number): void => {
      for (const s of room.spawns.filter((sp) => sp.ch === ch)) {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.arc(x + ((s.tx + 0.5) / room.w) * r.cw * cellW, y + ((s.ty + 0.5) / room.h) * r.ch * cellH, size, 0, Math.PI * 2);
        ctx.fill();
      }
    };
    if (visited) icon('S', MARK.bell, 3);
    if (r.boss && visited) {
      // Gardien : losange plein à vaincre, creux et barré une fois vaincu.
      const done = !!g.progress.bosses[r.boss];
      for (const s of room.spawns.filter((sp) => sp.ch === 'B')) {
        const cx = x + ((s.tx + 0.5) / room.w) * r.cw * cellW;
        const cy = y + ((s.ty + 0.5) / room.h) * r.ch * cellH;
        ctx.beginPath();
        ctx.moveTo(cx, cy - 6);
        ctx.lineTo(cx + 6, cy);
        ctx.lineTo(cx, cy + 6);
        ctx.lineTo(cx - 6, cy);
        ctx.closePath();
        ctx.lineWidth = 2;
        if (done) {
          ctx.strokeStyle = MARK.bossDone;
          ctx.stroke();
          ctx.moveTo(cx - 3, cy - 3);
          ctx.lineTo(cx + 3, cy + 3);
          ctx.stroke();
        } else {
          ctx.fillStyle = MARK.bossLive;
          ctx.fill();
        }
      }
    }
    if (r.id === g.roomId) {
      const p = g.player;
      const px = x + (p.x / (room.w * 16)) * r.cw * cellW;
      const py = y + (p.y / (room.h * 16)) * r.ch * cellH;
      ctx.fillStyle = '#ffffff';
      ctx.globalAlpha = 0.6 + Math.sin(time / 8) * 0.4;
      ctx.beginPath();
      ctx.arc(px, py, 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
  }
}
