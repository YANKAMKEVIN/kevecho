import { input, type InputFrame } from '../src/core/input';
import type { AbilityId, BossId, GameState } from '../src/core/types';
import { newGame, step } from '../src/sim/game';
import { loadRoom, placePlayerAt } from '../src/sim/roomload';

/** Partie neuve, éventuellement placée dans une salle avec des capacités. */
export function setup(opts: { room?: string; x?: number; feet?: number; abilities?: AbilityId[]; bosses?: BossId[] } = {}): GameState {
  const g = newGame(1);
  for (const a of opts.abilities ?? []) g.progress.abilities[a] = true;
  for (const b of opts.bosses ?? []) g.progress.bosses[b] = true;
  if (opts.room) {
    loadRoom(g, opts.room);
    placePlayerAt(g, opts.x ?? 100, opts.feet ?? 14 * 16);
  }
  // Laisse le joueur se poser.
  run(g, 4, {});
  return g;
}

/** Avance n frames avec la même entrée. */
export function run(g: GameState, n: number, held: Partial<InputFrame>, opts?: { ai?: boolean }): void {
  const i = input(held);
  for (let k = 0; k < n; k++) step(g, i, opts);
}

/** Une pression brève (1 frame) puis relâche. */
export function tap(g: GameState, held: Partial<InputFrame>, after = 1): void {
  run(g, 1, held);
  run(g, after, {});
}
