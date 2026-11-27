import { emptyInput, type InputFrame } from '../core/input';
import type { Enemy, GameState } from '../core/types';
import { step } from '../sim/game';
import { has } from '../sim/player';

/**
 * Combat du bot par anticipation : pour chaque tactique candidate, on simule
 * l'avenir proche avec le vrai moteur (ennemis et boss actifs) et on garde
 * celle qui inflige le plus de dégâts sans en subir.
 */

type Tactic = (f: number, g: GameState) => InputFrame;

const HORIZON = 40;

function towards(g: GameState, e: Enemy): -1 | 1 {
  return e.x + e.w / 2 > g.player.x + g.player.w / 2 ? 1 : -1;
}

export function nearestEnemy(g: GameState): Enemy | null {
  let best: Enemy | null = null;
  let bd = Infinity;
  const p = g.player;
  for (const e of g.enemies) {
    if (e.hp <= 0 || e.state === 'dying') continue;
    const d = Math.hypot(e.x + e.w / 2 - (p.x + p.w / 2), e.y + e.h / 2 - (p.y + p.h / 2));
    if (d < bd) {
      bd = d;
      best = e;
    }
  }
  return best;
}

function dirInput(d: -1 | 1 | 0): Partial<InputFrame> {
  return d < 0 ? { left: true } : d > 0 ? { right: true } : {};
}

function tactics(g: GameState, target: Enemy): Tactic[] {
  const t = (fn: (f: number, s: GameState, d: -1 | 1) => Partial<InputFrame>): Tactic => (f, s) => {
    const e = s.enemies.find((o) => o.id === target.id) ?? target;
    return { ...emptyInput(), ...fn(f, s, towards(s, e)) };
  };
  const out: Tactic[] = [
    t(() => ({})),
    t(() => ({ left: true })),
    t(() => ({ right: true })),
    t((f) => ({ left: true, jump: f < 16 })),
    t((f) => ({ right: true, jump: f < 16 })),
    t((f) => ({ jump: f < 16 })),
    t((f, _s, d) => ({ ...dirInput(d), attack: f % 10 === 0 })),
    t((f, _s, d) => ({ ...(f < 4 ? dirInput(d) : {}), attack: f % 10 === 0 })),
    t((f, _s, d) => ({ ...dirInput((-d) as -1 | 1), attack: f % 10 === 0 })),
    t((f, _s, d) => ({ ...dirInput(d), jump: f < 14, attack: f % 10 === 4 })),
    t((f, _s, d) => ({ ...dirInput(d), jump: f < 14, down: f > 14, attack: f > 14 && f % 8 === 0 })),
    t((f, _s, d) => ({ ...(f < 6 ? dirInput(d) : {}), up: true, attack: f % 10 === 0 })),
    t((f, _s, d) => ({ ...dirInput((-d) as -1 | 1), jump: f < 16 })),
  ];
  if (has(g, 'elan')) {
    out.push(t((f) => ({ left: true, dash: f === 0 })));
    out.push(t((f) => ({ right: true, dash: f === 0 })));
    out.push(t((f, _s, d) => ({ ...dirInput((-d) as -1 | 1), jump: f < 16, dash: f === 8 })));
  }
  if (has(g, 'envol')) {
    out.push(t((f, _s, d) => ({ ...dirInput((-d) as -1 | 1), jump: f < 12 || (f > 14 && f < 28) })));
    out.push(t((f) => ({ jump: f < 12 || (f > 14 && f < 28) })));
  }
  if (has(g, 'echo')) out.push(t((f, _s, d) => ({ ...dirInput(d), echo: f % 12 === 0 })));
  if (has(g, 'plongeon')) out.push(t((f, _s, d) => ({ ...dirInput(d), jump: f < 14, down: f >= 16, dash: f === 17 })));
  return out;
}

function totalEnemyHp(g: GameState): number {
  let s = 0;
  for (const e of g.enemies) s += Math.max(0, e.hp) * (e.boss ? 1 : 1.5);
  return s;
}

function evaluate(start: GameState, tac: Tactic, targetId: number): number {
  const g = structuredClone(start);
  const hp0 = g.player.hp;
  const room0 = g.roomId;
  const ehp0 = totalEnemyHp(g);
  let score = 0;
  let firstHit = -1;
  for (let f = 0; f < HORIZON; f++) {
    step(g, tac(f, g));
    if (g.player.hp < hp0 && firstHit < 0) firstHit = f;
    if (g.mode === 'dead') {
      score -= 100000;
      break;
    }
    if (g.roomId !== room0) {
      score -= 5000; // fuir dans la salle voisine ne règle rien
      break;
    }
    if (g.mode !== 'play') break;
  }
  const lost = hp0 - g.player.hp;
  // Plus le coup arrive tôt, plus il est pénalisé.
  score -= lost * (220 + (firstHit >= 0 ? (HORIZON - firstHit) * 6 : 0));
  score += (ehp0 - totalEnemyHp(g)) * 40;
  const e = g.enemies.find((o) => o.id === targetId);
  if (e) {
    const p = g.player;
    const dx = Math.abs(e.x + e.w / 2 - (p.x + p.w / 2)) - e.w / 2;
    const dy = Math.abs(e.y + e.h / 2 - (p.y + p.h / 2));
    score -= Math.abs(dx - 18) * 0.15 + dy * 0.05;
  }
  if (g.player.hazardTimer > 0) score -= 400;
  return score;
}

/** Choisit la tactique ; renvoie les entrées des prochaines frames. */
export function fightStep(g: GameState, frames = 8): InputFrame[] {
  const target = nearestEnemy(g);
  if (!target) return [emptyInput()];
  let best: Tactic | null = null;
  let bestScore = -Infinity;
  for (const tac of tactics(g, target)) {
    const s = evaluate(g, tac, target.id);
    if (s > bestScore) {
      bestScore = s;
      best = tac;
    }
  }
  const out: InputFrame[] = [];
  const sim = structuredClone(g);
  for (let f = 0; f < frames; f++) {
    const inp = (best as Tactic)(f, sim);
    out.push(inp);
    step(sim, inp);
  }
  return out;
}
