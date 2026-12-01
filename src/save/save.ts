import type { AbilityId, BossId, Progress } from '../core/types';
import { newProgress, START_ROOM } from '../sim/game';
import { spawnPos } from '../sim/roomload';
import { allRooms, getRoom } from '../world/world';

/**
 * Sauvegarde versionnée et robuste :
 * - enveloppe { v, savedAt, checksum, data } ;
 * - migrations successives des anciennes versions ;
 * - validation stricte et réparation des champs abîmés ;
 * - double écriture (principale + secours) pour survivre à une écriture coupée.
 */
export const SAVE_VERSION = 3;
export const SLOT_COUNT = 3;

export interface SaveEnvelope {
  v: number;
  savedAt: number;
  checksum: string;
  data: unknown;
}

export interface StorageLike {
  getItem(k: string): string | null;
  setItem(k: string, v: string): void;
  removeItem(k: string): void;
}

const ABILITIES: AbilityId[] = ['elan', 'agrippe', 'echo', 'envol', 'plongeon'];
const BOSSES: BossId[] = ['gardien', 'reine', 'leviathan', 'fondeur', 'sourdine'];

export function slotKey(slot: number): string {
  return `kevecho.save.${slot}`;
}
function backupKey(slot: number): string {
  return `kevecho.save.${slot}.bak`;
}

/** Empreinte FNV-1a 32 bits (détecte les sauvegardes corrompues). */
export function checksum(text: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

export function encode(progress: Progress, now = Date.now()): string {
  const json = JSON.stringify(progress);
  const env: SaveEnvelope = { v: SAVE_VERSION, savedAt: now, checksum: checksum(json), data: progress };
  return JSON.stringify(env);
}

type Migration = (data: Record<string, unknown>) => Record<string, unknown>;

/** v1 → v2 : « relics » devient « abilities », ajout des compteurs de dialogue et de la boutique. */
const MIGRATIONS: Record<number, Migration> = {
  1: (d) => {
    const out: Record<string, unknown> = { ...d };
    if (Array.isArray(d.relics)) {
      const abilities: Record<string, true> = {};
      for (const r of d.relics) if (typeof r === 'string') abilities[r] = true;
      out.abilities = abilities;
      delete out.relics;
    }
    out.talked ??= {};
    out.shop ??= {};
    return out;
  },
  /** v2 → v3 : drapeau du premier geste guidé ; une partie déjà commencée n'a plus besoin de la main fantôme. */
  2: (d) => ({ ...d, tutorialDone: true }),
};

function isObj(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function trueMap(v: unknown, allowed?: readonly string[]): Record<string, true> {
  const out: Record<string, true> = {};
  if (!isObj(v)) return out;
  for (const [k, val] of Object.entries(v)) if (val === true && (!allowed || allowed.includes(k))) out[k] = true;
  return out;
}

function num(v: unknown, def: number, min: number, max: number): number {
  return typeof v === 'number' && Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : def;
}

/** Positions exactes des cloches de repos d'une salle (pieds de Lio). */
function bellsOf(roomId: string): { x: number; y: number }[] {
  const n = getRoom(roomId).spawns.filter((sp) => sp.ch === 'S').length;
  return Array.from({ length: n }, (_, i) => spawnPos(roomId, 'S', i) as { x: number; y: number });
}

/**
 * Le point de réapparition doit être une vraie cloche : sinon (salle inconnue,
 * salle sans cloche, coordonnées absentes ou trafiquées, ancienne version sans
 * coordonnées) on revient à une cloche connue au lieu de faire apparaître Lio
 * dans la roche.
 */
function bellSpot(room: unknown, x: unknown, y: unknown): { room: string; x: number; y: number } {
  const known = typeof room === 'string' && allRooms().some((r) => r.id === room);
  const bells = known ? bellsOf(room) : [];
  const exact = bells.find((b) => typeof x === 'number' && typeof y === 'number' && Math.abs(b.x - x) < 1 && Math.abs(b.y - y) < 1);
  if (exact) return { room: room as string, ...exact };
  if (bells[0]) return { room: room as string, ...bells[0] };
  const start = bellsOf(START_ROOM)[0] as { x: number; y: number };
  return { room: START_ROOM, ...start };
}

/** Valide et répare une progression (les champs invalides reprennent leur valeur par défaut). */
export function sanitize(raw: unknown): Progress {
  const base = newProgress();
  if (!isObj(raw)) return base;
  const roomIds = new Set(allRooms().map((r) => r.id));
  const broken: Record<string, number[]> = {};
  if (isObj(raw.broken)) {
    for (const [room, list] of Object.entries(raw.broken)) {
      if (!roomIds.has(room) || !Array.isArray(list)) continue;
      broken[room] = list.filter((n): n is number => Number.isInteger(n) && n >= 0 && n < 20000);
    }
  }
  const talked: Record<string, number> = {};
  if (isObj(raw.talked)) for (const [k, v] of Object.entries(raw.talked)) talked[k] = num(v, 0, 0, 9999);
  const bell = bellSpot(raw.bellRoom, raw.bellX, raw.bellY);
  return {
    abilities: trueMap(raw.abilities, ABILITIES),
    bosses: trueMap(raw.bosses, BOSSES),
    fragments: trueMap(raw.fragments),
    chests: trueMap(raw.chests),
    broken,
    visited: Object.fromEntries(Object.keys(trueMap(raw.visited)).filter((k) => roomIds.has(k)).map((k) => [k, true as const])),
    shop: trueMap(raw.shop),
    notes: Math.floor(num(raw.notes, 0, 0, 999999)),
    maxHp: Math.floor(num(raw.maxHp, base.maxHp, base.maxHp, 20)),
    bellRoom: bell.room,
    bellX: bell.x,
    bellY: bell.y,
    playFrames: Math.floor(num(raw.playFrames, 0, 0, Number.MAX_SAFE_INTEGER)),
    deaths: Math.floor(num(raw.deaths, 0, 0, 999999)),
    talked,
    tutorialDone: raw.tutorialDone === true,
  };
}

export type DecodeResult =
  | { ok: true; progress: Progress; savedAt: number; migratedFrom: number | null }
  | { ok: false; reason: 'empty' | 'json' | 'checksum' | 'version' | 'format' };

export function decode(text: string | null): DecodeResult {
  if (!text) return { ok: false, reason: 'empty' };
  let env: unknown;
  try {
    env = JSON.parse(text);
  } catch {
    return { ok: false, reason: 'json' };
  }
  if (!isObj(env) || typeof env.v !== 'number' || !isObj(env.data)) return { ok: false, reason: 'format' };
  if (env.v > SAVE_VERSION || env.v < 1) return { ok: false, reason: 'version' };
  if (typeof env.checksum !== 'string' || env.checksum !== checksum(JSON.stringify(env.data))) return { ok: false, reason: 'checksum' };
  let data = env.data;
  const from = env.v;
  for (let v = env.v; v < SAVE_VERSION; v++) {
    const m = MIGRATIONS[v];
    if (m) data = m(data);
  }
  return {
    ok: true,
    progress: sanitize(data),
    savedAt: typeof env.savedAt === 'number' ? env.savedAt : 0,
    migratedFrom: from < SAVE_VERSION ? from : null,
  };
}

export class SaveStore {
  constructor(private storage: StorageLike | null) {}

  save(slot: number, progress: Progress, now = Date.now()): boolean {
    if (!this.storage) return false;
    const text = encode(progress, now);
    try {
      // On garde l'ancienne sauvegarde valide en secours avant d'écrire.
      const prev = this.storage.getItem(slotKey(slot));
      if (prev && decode(prev).ok) this.storage.setItem(backupKey(slot), prev);
      this.storage.setItem(slotKey(slot), text);
      return true;
    } catch {
      return false;
    }
  }

  load(slot: number): DecodeResult & { fromBackup?: boolean } {
    if (!this.storage) return { ok: false, reason: 'empty' };
    let main: string | null = null;
    let bak: string | null = null;
    try {
      main = this.storage.getItem(slotKey(slot));
      bak = this.storage.getItem(backupKey(slot));
    } catch {
      return { ok: false, reason: 'empty' };
    }
    const res = decode(main);
    if (res.ok) return res;
    const back = decode(bak);
    if (back.ok) return { ...back, fromBackup: true };
    return res;
  }

  remove(slot: number): void {
    try {
      this.storage?.removeItem(slotKey(slot));
      this.storage?.removeItem(backupKey(slot));
    } catch {
      /* stockage indisponible */
    }
  }

  summary(slot: number): { exists: boolean; progress?: Progress; savedAt?: number } {
    const r = this.load(slot);
    return r.ok ? { exists: true, progress: r.progress, savedAt: r.savedAt } : { exists: false };
  }
}

/** Accès sûr à localStorage (navigation privée, iframe sandbox…). */
export function browserStorage(): StorageLike | null {
  try {
    const s = globalThis.localStorage;
    const k = '__kevecho_test__';
    s.setItem(k, '1');
    s.removeItem(k);
    return s;
  } catch {
    return null;
  }
}

/** Pourcentage de complétion (capacités, boss, fragments, salles). */
export function completion(p: Progress): number {
  const rooms = allRooms().length;
  const parts = Object.keys(p.abilities).length / 5 + Object.keys(p.bosses).length / 5 + Object.keys(p.fragments).length / 5 + Object.keys(p.visited).length / rooms;
  return Math.round((parts / 4) * 100);
}
