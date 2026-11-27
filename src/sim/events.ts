import type { GameEventType, GameState } from '../core/types';

export function emit(g: GameState, type: GameEventType, x: number, y: number, data?: string): void {
  g.events.push(data === undefined ? { type, x, y } : { type, x, y, data });
}

export function newId(g: GameState): number {
  return g.nextId++;
}
