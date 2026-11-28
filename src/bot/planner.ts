import { emptyInput, type InputFrame } from '../core/input';
import type { GameState } from '../core/types';
import { step } from '../sim/game';
import { has } from '../sim/player';
import { COMBAT, TILE } from '../core/constants';
import { getRoom } from '../world/world';
import { T } from '../world/tiles';

/**
 * Planificateur de déplacement du bot.
 * Il explore des « macro-actions » (marcher, sauter, ruer, sauter au mur…)
 * en les SIMULANT avec le vrai moteur (ennemis figés), puis cherche le
 * chemin le plus court (A*) jusqu'à un objectif. Rien n'est scripté :
 * si une salle est infranchissable, le bot ne trouve pas de chemin.
 */

export type Macro = InputFrame[];

export interface Goal {
  /** Vrai quand l'objectif est atteint dans l'état simulé. */
  reached: (g: GameState) => boolean;
  /** Point visé (pour l'heuristique), en pixels de la salle courante. */
  x: number;
  y: number;
}

interface Node {
  g: GameState;
  cost: number;
  f: number;
  path: Macro[];
  ends: { x: number; y: number }[];
}

export interface Plan { macros: Macro[]; ends: { x: number; y: number }[] }

const MAX_FRAMES = 170;

function clone(g: GameState): GameState {
  return structuredClone(g);
}

function key(g: GameState): string {
  const p = g.player;
  const broken = g.progress.broken[g.roomId]?.length ?? 0;
  return `${g.roomId}|${Math.round(p.x / 3)}|${Math.round(p.y / 3)}|${broken}|${p.onGround ? 1 : 0}|${p.wallDir}`;
}

export type Policy = (frame: number, g: GameState) => InputFrame;

function i(partial: Partial<InputFrame>): InputFrame {
  return { ...emptyInput(), ...partial };
}

const side = (d: -1 | 1): Partial<InputFrame> => (d < 0 ? { left: true } : { right: true });

/** Génère les politiques candidates depuis l'état courant. */
export function policies(g: GameState): Policy[] {
  const out: Policy[] = [];
  const p = g.player;
  const elan = has(g, 'elan');
  const envol = has(g, 'envol');
  const agrippe = has(g, 'agrippe');
  const dirs: (-1 | 1)[] = [-1, 1];
  if (p.wallDir !== 0 && agrippe) {
    // Accroché au mur : sauts muraux (en revenant vers le mur ou en s'éloignant).
    const toward = p.wallDir as -1 | 1;
    const away = (p.wallDir > 0 ? -1 : 1) as -1 | 1;
    for (const back of [true, false]) {
      out.push((f) => i({ jump: f < 14, ...(f >= 9 ? side(back ? toward : away) : side(away)) }));
    }
    if (elan) out.push((f) => i({ jump: f < 14, ...side(away), dash: f === 12 }));
    out.push(() => i({}));
    return out;
  }
  if (!p.onGround) {
    // En l'air (après un combat par exemple) : on se laisse retomber.
    out.push(() => i({}), () => i({ left: true }), () => i({ right: true }));
    if (envol && p.airJumps > 0) for (const d of dirs) out.push((f) => i({ jump: f < 16, ...side(d) }));
    return out;
  }
  for (const d of dirs) {
    for (const n of [5, 12, 26]) out.push((f) => i(f < n ? side(d) : {}));
  }
  for (const d of [-1, 0, 1] as const) {
    const h = d === 0 ? {} : side(d);
    for (const hold of [4, 10, 22]) {
      out.push((f) => i({ jump: f < hold, ...h }));
      if (d !== 0) out.push((f) => i({ jump: f < hold, ...(f > 10 ? h : {}) }));
    }
    if (d !== 0) out.push((f) => i({ jump: f < 22, ...(f < 12 ? h : {}) }));
  }
  if (elan) {
    for (const d of dirs) {
      out.push((f) => i({ dash: f === 0, ...side(d) }));
      for (const at of [8, 18]) out.push((f) => i({ jump: f < 22, ...side(d), dash: f === at }));
    }
  }
  if (envol) {
    for (const d of [-1, 0, 1] as const) {
      const h = d === 0 ? {} : side(d);
      for (const at of [14, 26]) out.push((f) => i({ jump: f < at - 2 || (f >= at && f < at + 18), ...h }));
    }
    if (elan) {
      for (const d of dirs) out.push((f) => i({ jump: f < 18 || (f >= 20 && f < 36), ...side(d), dash: f === 40 }));
    }
  }
  if (p.onGround) out.push((f) => i({ down: f < 3, jump: f === 1 }));
  if (has(g, 'echo') && p.echoCooldown === 0 && crystalNear(g)) out.push((f) => i({ echo: f === 0 }));
  if (has(g, 'plongeon')) {
    for (const at of [14, 24]) out.push((f) => i({ jump: f < 12, down: f >= at, dash: f === at + 1 }));
  }
  return out;
}

function crystalNear(g: GameState): boolean {
  const room = getRoom(g.roomId);
  const p = g.player;
  const cx = (p.x + p.w / 2) / TILE;
  const cy = (p.y + p.h / 2) / TILE;
  const r = COMBAT.echoRadius / TILE + 0.5;
  for (let ty = Math.floor(cy - r); ty <= cy + r; ty++) {
    for (let tx = Math.floor(cx - r); tx <= cx + r; tx++) {
      if (tx < 0 || ty < 0 || tx >= room.w || ty >= room.h) continue;
      if (g.tiles[ty * room.w + tx] === T.Crystal) return true;
    }
  }
  return false;
}

export interface SimResult { g: GameState; inputs: Macro; ok: boolean }

/** Simule une politique jusqu'à un état stable (au sol, au mur, ou changement de salle). */
export function simulate(start: GameState, policy: Policy, goal?: Goal): SimResult {
  const g = clone(start);
  const room0 = g.roomId;
  const hp0 = g.player.hp;
  const inputs: Macro = [];
  let left = !g.player.onGround;
  for (let f = 0; f < MAX_FRAMES; f++) {
    const inp = policy(f, g);
    inputs.push(inp);
    step(g, inp, { ai: false });
    if (g.mode === 'banner') {
      // Objet ramassé : le joueur fermera la bannière ; on la referme ici.
      if (goal && goal.reached(g)) return { g, inputs, ok: true };
      g.banner = null;
      g.mode = 'play';
    }
    if (goal && goal.reached(g)) return { g, inputs, ok: true };
    if (g.player.hp < hp0 || g.player.hazardTimer > 0 || g.mode !== 'play') return { g, inputs, ok: false };
    if (g.roomId !== room0) return { g, inputs, ok: true };
    const p = g.player;
    if (!p.onGround) left = true;
    const settled = p.onGround && Math.abs(p.vx) < 0.05 && p.dashTimer === 0 && p.attackTimer === 0;
    if (left && p.onGround && f >= 2) return { g, inputs, ok: true };
    if (!left && f >= 3 && settled && !anyHeld(inp)) return { g, inputs, ok: true };
    if (left && f >= 6 && p.wallDir !== 0 && p.vy >= 0 && p.wallJumpLock === 0) return { g, inputs, ok: true };
  }
  return { g, inputs, ok: false };
}

function anyHeld(inp: InputFrame): boolean {
  return inp.left || inp.right || inp.jump || inp.dash;
}

class Heap {
  private a: Node[] = [];
  get size(): number {
    return this.a.length;
  }
  push(n: Node): void {
    const a = this.a;
    a.push(n);
    let k = a.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if ((a[p] as Node).f <= n.f) break;
      a[k] = a[p] as Node;
      k = p;
    }
    a[k] = n;
  }
  pop(): Node | undefined {
    const a = this.a;
    const top = a[0];
    const last = a.pop();
    if (a.length > 0 && last) {
      let k = 0;
      for (;;) {
        const l = 2 * k + 1;
        const r = l + 1;
        let m = k;
        if (l < a.length && (a[l] as Node).f < (m === k ? last.f : (a[m] as Node).f)) m = l;
        if (r < a.length && (a[r] as Node).f < (m === k ? last.f : (a[m] as Node).f)) m = r;
        if (m === k) break;
        a[k] = a[m] as Node;
        k = m;
      }
      a[k] = last;
    }
    return top;
  }
}

/** A* sur les macro-actions. Renvoie la suite d'entrées, ou null. */
export function plan(start: GameState, goal: Goal, maxNodes = 6000): Plan | null {
  const heap = new Heap();
  const seen = new Set<string>();
  const h = (g: GameState): number => {
    if (g.roomId !== start.roomId) return 0;
    const p = g.player;
    return Math.hypot(p.x + p.w / 2 - goal.x, p.y + p.h / 2 - goal.y) / 3;
  };
  const s0 = clone(start);
  heap.push({ g: s0, cost: 0, f: h(s0), path: [], ends: [] });
  seen.add(key(s0));
  let expanded = 0;
  while (heap.size > 0 && expanded < maxNodes) {
    const node = heap.pop() as Node;
    if (goal.reached(node.g)) return { macros: node.path, ends: node.ends };
    expanded++;
    for (const pol of policies(node.g)) {
      const r = simulate(node.g, pol, goal);
      if (!r.ok) continue;
      const k = key(r.g);
      if (seen.has(k)) continue;
      seen.add(k);
      const cost = node.cost + r.inputs.length + 4;
      const n: Node = { g: r.g, cost, f: cost + h(r.g) * 1.2, path: [...node.path, r.inputs], ends: [...node.ends, { x: r.g.player.x, y: r.g.player.y }] };
      if (goal.reached(r.g)) return { macros: n.path, ends: n.ends };
      // Changement de salle non désiré : on n'explore pas au-delà.
      if (r.g.roomId !== start.roomId) continue;
      heap.push(n);
    }
  }
  return null;
}
