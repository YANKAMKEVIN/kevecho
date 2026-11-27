import type { AbilityId, BossId, EnemyKind, NpcId, ZoneId } from '../core/types';

export interface RoomDef {
  id: string;
  zone: ZoneId;
  name: string;
  /** Position et taille sur la grille de carte (en cellules de 30×17 tuiles). */
  gx: number;
  gy: number;
  cw: number;
  ch: number;
  map: string[];
  relic?: AbilityId;
  boss?: BossId;
  npcs?: NpcId[];
  /** Colonne (tuiles) à franchir pour déclencher le boss. */
  bossTriggerX?: number;
}

export const ENEMY_CHAR: Record<string, EnemyKind> = {
  r: 'rampemousse',
  b: 'chauvecloche',
  s: 'sporelin',
  l: 'luciodard',
  c: 'crabegong',
  m: 'meduse',
  g: 'fondeux',
  a: 'salamandre',
  w: 'sentinelle',
  x: 'spectre',
};
