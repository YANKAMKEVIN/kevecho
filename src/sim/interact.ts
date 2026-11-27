import { TILE } from '../core/constants';
import type { GameState, NpcId } from '../core/types';
import { getRoom } from '../world/world';
import { moveRect, overlap, type RoomGeom } from './collision';
import { ABILITIES, NPC_INFO, npcLines, SHOP } from './content';
import { dropNotes } from './combat';
import { emit } from './events';
import { loadRoom, placePlayerAt } from './roomload';

const REACH = 22;

/** Met à jour les objets ramassables. */
export function updatePickups(g: GameState, geom: RoomGeom): void {
  const p = g.player;
  const pcx = p.x + p.w / 2;
  const pcy = p.y + p.h / 2;
  for (const it of g.pickups) {
    it.age++;
    if (it.kind === 'note') {
      const dx = pcx - it.x;
      const dy = pcy - it.y;
      const d = Math.hypot(dx, dy);
      if (it.age > 20 && d < 56) {
        it.vx += (dx / (d || 1)) * 0.6;
        it.vy += (dy / (d || 1)) * 0.6;
        it.vx *= 0.9;
        it.vy *= 0.9;
        it.x += it.vx;
        it.y += it.vy;
      } else {
        const box = { x: it.x - 3, y: it.y - 3, w: 6, h: 6, vx: it.vx * 0.98, vy: Math.min(it.vy + 0.25, 5) };
        const r = moveRect(geom, box, true);
        if (r.landed) box.vx *= 0.7;
        it.x = box.x + 3;
        it.y = box.y + 3;
        it.vx = box.vx;
        it.vy = box.vy;
      }
      if (it.age > 12 && d < 12) {
        g.progress.notes += it.value;
        it.value = 0;
        emit(g, 'pickup_note', it.x, it.y);
      }
      continue;
    }
    const box = { x: it.x - 9, y: it.y - 9, w: 18, h: 18 };
    if (!overlap(box, p)) continue;
    if (it.kind === 'chest') {
      if (it.key) g.progress.chests[it.key] = true;
      dropNotes(g, it.x, it.y - 6, 12);
      g.progress.notes += it.value - 12;
      it.value = 0;
      emit(g, 'chest', it.x, it.y);
      g.saveRequested = true;
    } else if (it.kind === 'fragment') {
      if (it.key) g.progress.fragments[it.key] = true;
      g.progress.maxHp++;
      p.hp = g.progress.maxHp;
      it.value = 0;
      emit(g, 'pickup_item', it.x, it.y, 'fragment');
      showBanner(g, 'Fragment de vitalité', 'Une cloche de vie de plus résonne en toi.', 'o_fragment');
      g.saveRequested = true;
    } else if (it.kind === 'relic' && it.ability) {
      g.progress.abilities[it.ability] = true;
      it.value = 0;
      const info = ABILITIES[it.ability];
      emit(g, 'ability', it.x, it.y, it.ability);
      showBanner(g, info.name, info.text, info.icon);
      g.saveRequested = true;
    } else if (it.kind === 'carillon') {
      it.value = 0;
      g.mode = 'ending';
      g.endingTimer = 0;
      emit(g, 'ending', it.x, it.y);
      g.saveRequested = true;
    }
  }
  // Seules les notes finissent par s'éteindre ; reliques et coffres restent.
  g.pickups = g.pickups.filter((it) => it.value > 0 && (it.kind !== 'note' || it.age < 3600));
}

export function showBanner(g: GameState, title: string, text: string, icon: string): void {
  g.banner = { title, text, icon, timer: 0 };
  g.mode = 'banner';
}

/** Cherche une cloche ou un personnage à portée et gère la touche Haut. */
export function updateInteractions(g: GameState, upPressed: boolean): void {
  const room = getRoom(g.roomId);
  const p = g.player;
  const pcx = p.x + p.w / 2;
  const feet = p.y + p.h;
  g.prompt = null;
  if (!p.onGround || g.bossActive) return;
  let npcIndex = 0;
  for (const s of room.spawns) {
    if (s.ch !== 'S' && s.ch !== 'N') continue;
    const x = s.tx * TILE + TILE / 2;
    const y = (s.ty + 1) * TILE;
    const isNpc = s.ch === 'N';
    const npc: NpcId | undefined = isNpc ? room.def.npcs?.[npcIndex++] : undefined;
    if (Math.abs(pcx - x) > REACH || Math.abs(feet - y) > 20) continue;
    if (!isNpc) {
      g.prompt = 'bell';
      g.promptId = `${g.roomId}:${s.tx}:${s.ty}`;
      if (upPressed) rest(g, x, y);
    } else if (npc) {
      g.prompt = npc === 'tintin' ? 'shop' : 'npc';
      g.promptId = npc;
      if (upPressed) talk(g, npc);
    }
    return;
  }
}

/** Repos à une cloche : soins, point de réapparition, sauvegarde, ennemis réinitialisés. */
export function rest(g: GameState, x: number, feetY: number): void {
  const pr = g.progress;
  pr.bellRoom = g.roomId;
  pr.bellX = x;
  pr.bellY = feetY;
  g.player.hp = pr.maxHp;
  loadRoom(g, g.roomId);
  placePlayerAt(g, x, feetY);
  g.player.onGround = true;
  g.saveRequested = true;
  emit(g, 'rest', x, feetY);
}

export function talk(g: GameState, npc: NpcId): void {
  const info = NPC_INFO[npc];
  g.dialog = { speaker: info.name, portrait: info.portrait, lines: npcLines(g, npc), index: 0 };
  g.mode = 'dialog';
  g.progress.talked[npc] = (g.progress.talked[npc] ?? 0) + 1;
  emit(g, 'talk', g.player.x, g.player.y, npc);
}

/** Fait avancer le dialogue ; ouvre la boutique à la fin pour Tintin. */
export function advanceDialog(g: GameState): void {
  const d = g.dialog;
  if (!d) {
    g.mode = 'play';
    return;
  }
  d.index++;
  if (d.index >= d.lines.length) {
    const wasTintin = d.speaker === NPC_INFO.tintin.name;
    g.dialog = null;
    g.mode = wasTintin ? 'shop' : 'play';
  }
}

export function buyItem(g: GameState, id: string): boolean {
  const item = SHOP.find((s) => s.id === id);
  if (!item || g.progress.shop[id] || g.progress.notes < item.price) return false;
  g.progress.notes -= item.price;
  g.progress.shop[id] = true;
  if (id.startsWith('frag')) {
    g.progress.maxHp++;
    g.player.hp = g.progress.maxHp;
  }
  emit(g, 'pickup_item', g.player.x, g.player.y, id);
  g.saveRequested = true;
  return true;
}

export function closeShop(g: GameState): void {
  if (g.mode === 'shop') g.mode = 'play';
}
