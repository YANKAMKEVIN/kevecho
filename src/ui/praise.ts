import type { BossId, EnemyKind, GameState, Progress } from '../core/types';
import { completion } from '../save/save';
import { BOSS_STATS } from '../sim/bosses';
import { allRooms, getRoom } from '../world/world';

/**
 * Mots de la fin (module pur, sans DOM) : titre de victoire qui change d'une partie
 * à l'autre, phrase qui nomme la performance, prochaine chose à aller chercher,
 * et, à la chute, la raison en une ligne.
 */
export const VICTORY_TITLES = [
  'Carillonneuse accomplie',
  'Le silence est brisé',
  'La cité retrouve sa voix',
  'Cloches en fête',
  'Sonneuse de légende',
  'Le chant revient',
  'Écho triomphant',
  'Lumière sur Résonance',
] as const;

/** Titre de victoire : sans chute, il le dit ; sinon il varie avec la partie jouée. */
export function victoryTitle(p: Progress): string {
  if (p.deaths === 0) return 'Sans une seule chute';
  const i = Math.abs(Math.floor(p.playFrames / 60) + p.deaths * 7 + p.notes) % VICTORY_TITLES.length;
  return VICTORY_TITLES[i] as string;
}

const plural = (n: number, one: string, many: string): string => `${n} ${n > 1 ? many : one}`;

/** Durée lisible : « 1 h 35 », « 47 min ». */
export function duration(frames: number): string {
  const min = Math.floor(frames / 3600);
  return min >= 60 ? `${Math.floor(min / 60)} h ${String(min % 60).padStart(2, '0')}` : `${Math.max(1, min)} min`;
}

/** Une phrase qui nomme ce que le joueur a accompli. */
export function performanceLine(p: Progress): string {
  const falls = p.deaths === 0 ? 'sans une seule chute' : `en ${plural(p.deaths, 'chute', 'chutes')}`;
  return `Cinq gardiens vaincus en ${duration(p.playFrames)}, ${falls} : ${completion(p)} % de la cité explorée.`;
}

/** Nombre de fragments de vitalité posés dans les salles. */
export function fragmentTotal(): number {
  let n = 0;
  for (const r of allRooms()) n += getRoom(r.id).spawns.filter((s) => s.ch === 'H').length;
  return n;
}

/** Ce qui attend encore le joueur : affiché en dernier sur l'écran de fin. */
export function nextReward(p: Progress): string {
  const frags = Math.max(0, fragmentTotal() - Object.keys(p.fragments).length);
  const rooms = Math.max(0, allRooms().length - Object.keys(p.visited).length);
  const left: string[] = [];
  if (frags > 0) left.push(plural(frags, 'fragment de vitalité', 'fragments de vitalité'));
  if (rooms > 0) left.push(plural(rooms, 'salle à découvrir', 'salles à découvrir'));
  if (left.length === 0) return 'Cité explorée à 100 % : chaque cloche chante. Saurais-tu la retraverser plus vite ?';
  return `Pour atteindre 100 % : ${left.join(' et ')}. « Reprendre l'écho », au titre, te ramène dans la cité.`;
}

const ENEMY_NAMES: Record<EnemyKind, string> = {
  rampemousse: 'un rampemousse', chauvecloche: 'une chauvecloche', sporelin: 'un sporelin', luciodard: 'un luciodard',
  crabegong: 'un crabegong', meduse: 'une méduse', fondeux: 'un fondeux', salamandre: 'une salamandre',
  sentinelle: 'une sentinelle', spectre: 'un spectre',
};

/**
 * Pourquoi Lio est tombée, lu dans l'état figé au moment de la chute : un piège
 * du décor (la simulation ne touche plus au joueur une fois à terre), le gardien
 * de l'arène, ou l'ennemi le plus proche.
 */
export function deathCause(g: GameState): string {
  const p = g.player;
  if (p.hazardTimer > 0) return 'Pointes et eaux noires ne pardonnent pas : saute par-dessus.';
  if (g.bossActive) return `${BOSS_STATS[g.bossActive as BossId].name} a eu le dernier mot : guette ses attaques annoncées.`;
  let best: GameState['enemies'][number] | null = null;
  let bestD = Infinity;
  for (const e of g.enemies) {
    const d = Math.hypot(e.x + e.w / 2 - (p.x + p.w / 2), e.y + e.h / 2 - (p.y + p.h / 2));
    if (d < bestD) {
      bestD = d;
      best = e;
    }
  }
  const name = best && !best.boss ? ENEMY_NAMES[best.kind as EnemyKind] : null;
  return name ? `Touchée par ${name} : garde tes distances ou frappe la première.` : 'Tes cloches de vie se sont tues : soigne-toi avec tes notes de résonance.';
}
