import { TILE } from '../src/core/constants';
import type { AbilityId, BossId, GameState } from '../src/core/types';
import { allRooms, getRoom } from '../src/world/world';
import { setup } from './helpers';

/** Boss, capacités et boss vaincus attendus au moment du combat, récompense. */
export const CASES: { id: BossId; abilities: AbilityId[]; bosses: BossId[]; reward?: AbilityId }[] = [
  { id: 'gardien', abilities: [], bosses: [], reward: 'elan' },
  { id: 'reine', abilities: ['elan', 'agrippe'], bosses: ['gardien'], reward: 'echo' },
  { id: 'leviathan', abilities: ['elan', 'agrippe', 'echo', 'envol'], bosses: ['gardien', 'reine'], reward: 'plongeon' },
  { id: 'fondeur', abilities: ['elan', 'agrippe', 'echo', 'envol', 'plongeon'], bosses: ['gardien', 'reine', 'leviathan'] },
  { id: 'sourdine', abilities: ['elan', 'agrippe', 'echo', 'envol', 'plongeon'], bosses: ['gardien', 'reine', 'leviathan', 'fondeur'] },
];

/** Lio placée dans l'arène, six tuiles à gauche du boss. */
export function arena(c: (typeof CASES)[number]): GameState {
  const def = allRooms().find((r) => r.boss === c.id);
  if (!def) throw new Error(`salle du boss ${c.id} introuvable`);
  const room = getRoom(def.id);
  const b = room.spawns.find((s) => s.ch === 'B');
  if (!b) throw new Error('pas de B');
  // Sol de l'arène : première tuile pleine sous le boss.
  let floor = b.ty + 1;
  while (floor < room.h && room.tiles[floor * room.w + b.tx] === 0) floor++;
  return setup({ room: def.id, x: (b.tx - 6) * TILE, feet: floor * TILE, abilities: c.abilities, bosses: c.bosses });
}

