import type { AbilityId, BossId } from '../../core/types';
import { allRooms } from '../world';
import { pogoCells } from './enemies';
import { spawnCell, worldGrid, type Kit, type WorldGrid } from './grid';
import { Reach } from './reach';

/** Étape de progression : un boss à vaincre ou une relique posée à ramasser. */
export interface Milestone {
  id: string;
  room: string;
  boss?: BossId;
  gives?: AbilityId;
}

/** Récompenses des boss (le reste vient des reliques posées). */
export const BOSS_REWARD: Partial<Record<BossId, AbilityId>> = { gardien: 'elan', reine: 'echo', leviathan: 'plongeon' };

/** Ordre de progression prévu par la conception. */
export const INTENDED_ORDER = ['gardien', 'agrippe', 'reine', 'envol', 'leviathan', 'fondeur', 'sourdine'] as const;

export function milestones(): Milestone[] {
  const out: Milestone[] = [];
  for (const r of allRooms()) {
    if (r.boss) out.push({ id: r.boss, room: r.id, boss: r.boss, gives: BOSS_REWARD[r.boss] });
    if (r.relic) out.push({ id: r.relic, room: r.id, gives: r.relic });
  }
  return out;
}

export interface StageReport {
  /** Étapes déjà franchies avant cette passe. */
  done: string[];
  /** Étapes accessibles avec ce kit. */
  available: string[];
  /** Salles atteignables. */
  rooms: string[];
  /** Positions debout d'où l'on ne peut plus revenir au point de départ (salle : nombre). */
  traps: Record<string, number>;
}

export interface ProgressionReport {
  stages: StageReport[];
  /** Ordre dans lequel les étapes ont été franchies (en suivant l'ordre prévu dès que possible). */
  order: string[];
  finished: boolean;
}

function kitOf(done: ReadonlySet<string>, all: Milestone[]): Kit {
  const kit: Kit = { abilities: {}, bosses: {} };
  for (const m of all) {
    if (!done.has(m.id)) continue;
    if (m.gives) kit.abilities[m.gives] = true;
    if (m.boss) kit.bosses[m.boss] = true;
  }
  return kit;
}

/** Une étape est accessible si Lio touche la relique, ou se tient dans l'arène du boss. */
function availableMilestones(grid: WorldGrid, stood: number[], touched: Uint8Array, all: Milestone[], done: ReadonlySet<string>): string[] {
  const roomsHere = new Set(stood.map((c) => grid.room[c] ?? -1));
  const out: string[] = [];
  for (const m of all) {
    if (done.has(m.id)) continue;
    if (m.boss) {
      if (roomsHere.has(grid.roomIds.indexOf(m.room))) out.push(m.id);
    } else {
      const r = spawnCell(grid, m.room, 'R');
      const cell = r.y * grid.w + r.x;
      // La relique flotte : on la touche avec n'importe quelle partie du corps.
      if (touched[cell] || touched[cell + grid.w]) out.push(m.id);
    }
  }
  return out;
}

/**
 * Positions (parmi `cells`) d'où l'on ne peut plus revenir à `home`.
 * Point fixe : une case est sûre si un bond mène à une case déjà sûre.
 */
export function trappedCells(reach: Reach, cells: number[], home: number): number[] {
  const safe = new Set<number>([home]);
  let pending = cells.filter((c) => c !== home);
  for (;;) {
    const next = pending.filter((c) => {
      if (reach.search(c, { target: (x) => safe.has(x) }).hit) {
        safe.add(c);
        return false;
      }
      return true;
    });
    if (next.length === pending.length) return next;
    pending = next;
  }
}

/** Case debout sous le point d'apparition « @ » du Sanctuaire. */
export function startCell(grid: WorldGrid, reach: Reach): number {
  const start = spawnCell(grid, 'sanct', '@');
  let s = start.y * grid.w + start.x;
  while (!reach.canStand(s) && s < grid.tiles.length) s += grid.w;
  return s;
}

export interface AnalysisOptions {
  /** Chercher les pièges sans retour (le plus coûteux). Vrai par défaut. */
  traps?: boolean;
  /** Modéliser le rebond sur les ennemis. Vrai par défaut. */
  pogo?: boolean;
}

/** Analyse d'une étape : ce qui est atteignable avec les étapes `done` franchies. */
export function analyseStage(done: ReadonlySet<string>, opts: AnalysisOptions = {}): StageReport {
  const grid = worldGrid();
  const all = milestones();
  const kit = kitOf(done, all);
  // Point fixe : où Lio passe décide où les ennemis peuvent être attirés,
  // donc où elle peut rebondir, donc où elle passe.
  let touched = new Uint8Array(grid.tiles.length);
  let count = -1;
  let reach: Reach;
  let home: number;
  let landed: number[];
  for (;;) {
    if (opts.pogo !== false) kit.pogo = pogoCells(grid, kit, touched);
    reach = new Reach(grid, kit);
    home = startCell(grid, reach);
    const t = new Uint8Array(grid.tiles.length);
    landed = reach.search(home, { explore: true, touch: (c) => (t[c] = 1) }).landed;
    touched = t;
    const n = t.reduce((a, v) => a + v, 0);
    if (n === count || opts.pogo === false) break;
    count = n;
  }
  const stood = [home, ...landed];
  const rooms = new Set(stood.map((c) => grid.roomIds[grid.room[c] ?? -1] ?? '?'));
  const traps: Record<string, number> = {};
  if (opts.traps !== false) {
    for (const c of trappedCells(reach, stood, home)) {
      const id = grid.roomIds[grid.room[c] ?? -1] ?? '?';
      traps[id] = (traps[id] ?? 0) + 1;
    }
  }
  const available = availableMilestones(grid, stood, touched, all, done);
  return { done: [...done], available, rooms: [...rooms].sort(), traps };
}

/**
 * Rejoue la progression : à chaque passe, calcule tout ce qui est atteignable
 * avec les capacités acquises, puis franchit la prochaine étape de l'ordre
 * prévu (ou, à défaut, la première accessible).
 */
export function analyseProgression(order: readonly string[] = INTENDED_ORDER, opts: AnalysisOptions = {}): ProgressionReport {
  const total = milestones().length;
  const done = new Set<string>();
  const stages: StageReport[] = [];
  while (done.size < total) {
    const st = analyseStage(done, opts);
    st.done = [...done];
    stages.push(st);
    if (st.available.length === 0) break;
    done.add(order.find((id) => !done.has(id) && st.available.includes(id)) ?? (st.available[0] as string));
  }
  return { stages, order: [...done], finished: done.size === total };
}

/**
 * Explore TOUS les ordres de progression possibles (chaque étape accessible
 * peut être franchie en premier) et renvoie les impasses : des ensembles
 * d'étapes franchies à partir desquels plus rien n'est accessible alors que
 * la partie n'est pas finie.
 */
export function deadEnds(opts: AnalysisOptions = {}): { explored: number; deadEnds: string[][] } {
  const total = milestones().length;
  const seen = new Set<string>();
  const out: string[][] = [];
  const visit = (done: Set<string>): void => {
    const key = [...done].sort().join(',');
    if (seen.has(key)) return;
    seen.add(key);
    if (done.size === total) return;
    const st = analyseStage(done, { ...opts, traps: false });
    if (st.available.length === 0) out.push([...done].sort());
    for (const m of st.available) visit(new Set([...done, m]));
  };
  visit(new Set());
  return { explored: seen.size, deadEnds: out };
}
