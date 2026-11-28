import { CELL_H, CELL_W, TILE } from '../core/constants';
import { emptyInput, input, type InputFrame } from '../core/input';
import type { GameState } from '../core/types';
import { step } from '../sim/game';
import { allRooms, getRoom, roomAtCell, roomOrigin } from '../world/world';
import { T } from '../world/tiles';
import { fightStep, nearestEnemy } from './fight';
import { plan, type Goal, type Plan } from './planner';
import { inputMask } from './replay';

/** Graphe des salles : voisins par ouvertures, avec le point de passage. */
interface Exit { to: string; x: number; y: number }

let exitCache: Map<string, Exit[]> | null = null;

export function roomExits(): Map<string, Exit[]> {
  if (exitCache) return exitCache;
  const map = new Map<string, Exit[]>();
  for (const def of allRooms()) {
    const r = getRoom(def.id);
    const found = new Map<string, { sx: number; sy: number; n: number }>();
    const add = (lx: number, ly: number, gx: number, gy: number): void => {
      const n = roomAtCell(Math.floor(gx / CELL_W), Math.floor(gy / CELL_H));
      if (!n || n.id === def.id) return;
      const acc = found.get(n.id) ?? { sx: 0, sy: 0, n: 0 };
      acc.sx += lx;
      acc.sy += ly;
      acc.n++;
      found.set(n.id, acc);
    };
    const ox = def.gx * CELL_W;
    const oy = def.gy * CELL_H;
    for (let y = 0; y < r.h; y++) {
      if (r.tiles[y * r.w] !== T.Solid) add(-1, y, ox - 1, oy + y);
      if (r.tiles[y * r.w + r.w - 1] !== T.Solid) add(r.w, y, ox + r.w, oy + y);
    }
    for (let x = 0; x < r.w; x++) {
      if (r.tiles[x] !== T.Solid) add(x, -1, ox + x, oy - 1);
      if (r.tiles[(r.h - 1) * r.w + x] !== T.Solid) add(x, r.h, ox + x, oy + r.h);
    }
    map.set(def.id, [...found].map(([to, a]) => ({ to, x: (a.sx / a.n + 0.5) * TILE, y: (a.sy / a.n + 0.5) * TILE })));
  }
  exitCache = map;
  return map;
}

/** Plus court chemin de salles (BFS) en évitant les passages bloqués. */
export function roomRoute(from: string, to: string, blocked: Set<string>): string[] | null {
  const exits = roomExits();
  const prev = new Map<string, string>();
  const q = [from];
  const seen = new Set([from]);
  while (q.length) {
    const cur = q.shift() as string;
    if (cur === to) {
      const path = [cur];
      let c = cur;
      while (prev.has(c)) {
        c = prev.get(c) as string;
        path.unshift(c);
      }
      return path;
    }
    for (const e of exits.get(cur) ?? []) {
      if (seen.has(e.to) || blocked.has(`${cur}>${e.to}`)) continue;
      seen.add(e.to);
      prev.set(e.to, cur);
      q.push(e.to);
    }
  }
  return null;
}

interface Objective { label: string; room: string; done: (g: GameState) => boolean }

export const OBJECTIVES: Objective[] = [
  { label: "Vaincre le Gardien d'Ambre", room: 'ambB', done: (g) => !!g.progress.abilities.elan },
  { label: "Prendre l'Agrippe", room: 'fon3', done: (g) => !!g.progress.abilities.agrippe },
  { label: 'Vaincre la Reine Mycélienne', room: 'fonB', done: (g) => !!g.progress.abilities.echo },
  { label: "Prendre l'Envol", room: 'aq3', done: (g) => !!g.progress.abilities.envol },
  { label: 'Vaincre le Léviathan', room: 'aqB', done: (g) => !!g.progress.abilities.plongeon },
  { label: 'Vaincre le Maître-Fondeur', room: 'fdB', done: (g) => !!g.progress.bosses.fondeur },
  { label: 'Vaincre la Sourdine', room: 'befB', done: (g) => g.mode === 'ending' },
];

export interface BotLog { (msg: string): void }

function abilityKey(g: GameState): string {
  return Object.keys(g.progress.abilities).sort().join(',') + '|' + Object.keys(g.progress.bosses).length;
}

/**
 * Bot joueur : enchaîne les objectifs, planifie chaque salle, combat par anticipation.
 * Il ne joue qu'avec des entrées de manette, comme un humain.
 */
export class Bot {
  private queue: InputFrame[] = [];
  private current: Plan | null = null;
  private macroIndex = 0;
  private macroFrame = 0;
  private blocked = new Set<string>();
  private blockedFor = '';
  private failures = 0;
  private lastClear = -10000;
  log: BotLog = () => {};

  objective(g: GameState): Objective | null {
    return OBJECTIVES.find((o) => !o.done(g)) ?? null;
  }

  /** Entrée pour la prochaine frame. */
  next(g: GameState): InputFrame {
    if (g.mode === 'banner') return g.banner && g.banner.timer > 41 && g.frame % 2 === 0 ? input({ attack: true }) : emptyInput();
    if (g.mode === 'dialog') return g.frame % 2 === 0 ? input({ jump: true }) : emptyInput();
    if (g.mode === 'shop') return g.frame % 2 === 0 ? input({ dash: true }) : emptyInput();
    if (g.mode !== 'play') {
      this.reset();
      return emptyInput();
    }
    if (this.queue.length > 0) return this.queue.shift() as InputFrame;

    // Combat dès qu'un ennemi menace.
    const foe = nearestEnemy(g);
    if (foe && (g.bossActive || this.threat(g, foe))) {
      this.current = null;
      this.queue = fightStep(g, 6);
      return this.queue.shift() as InputFrame;
    }
    // Soin si nécessaire.
    const p = g.player;
    if (p.onGround && p.hp <= Math.min(3, g.progress.maxHp - 1) && p.resonance >= 3) {
      this.current = null;
      this.queue = Array.from({ length: 47 }, () => input({ heal: true }));
      this.queue.push(emptyInput());
      return this.queue.shift() as InputFrame;
    }
    // Suivi du plan.
    if (this.current && this.macroIndex < this.current.macros.length) {
      const macro = this.current.macros[this.macroIndex] as InputFrame[];
      if (this.macroFrame < macro.length) return macro[this.macroFrame++] as InputFrame;
      const end = this.current.ends[this.macroIndex];
      this.macroIndex++;
      this.macroFrame = 0;
      if (end && Math.hypot(end.x - p.x, end.y - p.y) > 6) this.current = null; // dévié : on replanifie
      return emptyInput();
    }
    this.current = this.makePlan(g);
    this.macroIndex = 0;
    this.macroFrame = 0;
    if (!this.current) {
      this.failures++;
      // Petit pas au hasard pour se décoincer.
      this.queue = Array.from({ length: 10 }, () => input(this.failures % 2 ? { left: true } : { right: true }));
      return this.queue.shift() as InputFrame;
    }
    const first = this.current.macros[0];
    if (!first) {
      this.current = null;
      return emptyInput();
    }
    this.macroFrame = 1;
    return first[0] ?? emptyInput();
  }

  failuresCount(): number {
    return this.failures;
  }

  private reset(): void {
    this.queue = [];
    this.current = null;
  }

  private threat(g: GameState, foe: { x: number; y: number; w: number; h: number }): boolean {
    const p = g.player;
    const dx = Math.abs(foe.x + foe.w / 2 - (p.x + p.w / 2));
    const dy = Math.abs(foe.y + foe.h / 2 - (p.y + p.h / 2));
    return dx < 90 && dy < 60;
  }

  private makePlan(g: GameState): Plan | null {
    const obj = this.objective(g);
    if (!obj) return null;
    const ak = abilityKey(g);
    if (ak !== this.blockedFor) {
      this.blocked.clear();
      this.blockedFor = ak;
    }
    if (g.roomId === obj.room) return this.planInRoom(g, obj);
    for (let attempt = 0; attempt < 12; attempt++) {
      const route = roomRoute(g.roomId, obj.room, this.blocked);
      if (!route || route.length < 2) {
        if (this.blocked.size > 0 && g.frame - this.lastClear > 600) {
          this.lastClear = g.frame;
          // Les blocages datent peut-être d'un état passé (verrou de boss…) : on réessaie tout.
          this.log(`aucune route vers ${obj.room} depuis ${g.roomId} : on lève les blocages`);
          this.blocked.clear();
          continue;
        }
        this.log(`aucune route vers ${obj.room} depuis ${g.roomId}`);
        return null;
      }
      const nextRoom = route[1] as string;
      const exit = (roomExits().get(g.roomId) ?? []).find((e) => e.to === nextRoom);
      const goal: Goal = { reached: (s) => s.roomId === nextRoom, x: exit?.x ?? 0, y: exit?.y ?? 0 };
      const p = plan(g, goal);
      if (p) return p;
      this.log(`passage ${g.roomId} > ${nextRoom} infranchissable pour l'instant`);
      this.blocked.add(`${g.roomId}>${nextRoom}`);
    }
    return null;
  }

  private planInRoom(g: GameState, obj: Objective): Plan | null {
    const item = g.pickups.find((it) => it.kind === 'relic' || it.kind === 'carillon');
    if (item) {
      const room = g.roomId;
      return plan(g, { reached: (s) => s.roomId === room && (s.mode !== 'play' || !s.pickups.some((o) => o.id === item.id)), x: item.x, y: item.y });
    }
    const room = getRoom(g.roomId);
    const b = room.spawns.find((s) => s.ch === 'B');
    if (b && room.def.boss && !g.progress.bosses[room.def.boss]) {
      const tx = b.tx * TILE;
      return plan(g, {
        reached: (s) => s.player.onGround && Math.abs((s.player.x + s.player.w / 2) - tx) < 8 * TILE && s.roomId === g.roomId,
        x: tx, y: (b.ty + 1) * TILE - 11,
      });
    }
    this.log(`objectif ${obj.label} : rien à faire dans ${g.roomId}`);
    return null;
  }
}

export interface RunResult {
  finished: boolean;
  frames: number;
  deaths: number;
  log: string[];
  /** Entrées jouées, image par image (pour enregistrer un rejeu). */
  masks: number[];
}

/**
 * Partie complète pilotée par le bot (sans rendu), découpée en tranches :
 * le générateur rend la main toutes les `chunk` images.
 */
export function* botRun(g: GameState, maxFrames: number, onProgress?: (g: GameState, label: string) => void, chunk = 1200): Generator<void, RunResult> {
  const bot = new Bot();
  const log: string[] = [];
  bot.log = (m) => log.push(`[${g.frame}] ${m}`);
  let lastObj = '';
  let lastRoom = '';
  const masks: number[] = [];
  for (let f = 0; f < maxFrames; f++) {
    const obj = bot.objective(g);
    if (!obj) break;
    if (obj.label !== lastObj) {
      lastObj = obj.label;
      log.push(`[${g.frame}] objectif : ${obj.label}`);
      onProgress?.(g, obj.label);
    }
    if (g.roomId !== lastRoom) {
      lastRoom = g.roomId;
      log.push(`[${g.frame}] salle ${g.roomId} (pv ${g.player.hp}/${g.progress.maxHp})`);
    }
    const inp = bot.next(g);
    masks.push(inputMask(inp));
    step(g, inp);
    if (f % chunk === chunk - 1) yield;
  }
  return { finished: g.mode === 'ending', frames: g.frame, deaths: g.progress.deaths, log, masks };
}

/** Lance une partie complète d'un seul tenant. */
export function runBot(g: GameState, maxFrames: number, onProgress?: (g: GameState, label: string) => void): RunResult {
  const it = botRun(g, maxFrames, onProgress);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
  }
}

/**
 * Même partie, en rendant la main à la boucle d'événements entre les tranches
 * (évite de bloquer le lanceur de tests sur les machines lentes).
 */
export async function runBotAsync(g: GameState, maxFrames: number, onProgress?: (g: GameState, label: string) => void): Promise<RunResult> {
  const it = botRun(g, maxFrames, onProgress);
  for (;;) {
    const r = it.next();
    if (r.done) return r.value;
    await new Promise<void>((resolve) => setTimeout(resolve, 0));
  }
}

export { roomOrigin };
