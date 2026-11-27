import type { StorageLike } from '../save/save';

/** Réglages du joueur, conservés séparément des sauvegardes. */
export interface Settings {
  music: number;
  sfx: number;
  vibrate: boolean;
  /** 'auto' : contrôles tactiles affichés seulement sur écran tactile. */
  touch: 'auto' | 'on' | 'off';
  shake: boolean;
  quality: 'auto' | 'high' | 'low';
  lastSlot: number;
}

export const SETTINGS_KEY = 'kevecho.settings';

export function defaultSettings(): Settings {
  return { music: 0.6, sfx: 0.8, vibrate: true, touch: 'auto', shake: true, quality: 'auto', lastSlot: 0 };
}

const clamp01 = (v: unknown, d: number): number => (typeof v === 'number' && Number.isFinite(v) ? Math.min(1, Math.max(0, v)) : d);
const oneOf = <T extends string>(v: unknown, list: readonly T[], d: T): T => (list.includes(v as T) ? (v as T) : d);

/** Relit des réglages en ignorant toute valeur invalide. */
export function sanitizeSettings(raw: unknown): Settings {
  const d = defaultSettings();
  if (!raw || typeof raw !== 'object') return d;
  const r = raw as Record<string, unknown>;
  return {
    music: clamp01(r.music, d.music),
    sfx: clamp01(r.sfx, d.sfx),
    vibrate: typeof r.vibrate === 'boolean' ? r.vibrate : d.vibrate,
    touch: oneOf(r.touch, ['auto', 'on', 'off'] as const, d.touch),
    shake: typeof r.shake === 'boolean' ? r.shake : d.shake,
    quality: oneOf(r.quality, ['auto', 'high', 'low'] as const, d.quality),
    lastSlot: typeof r.lastSlot === 'number' && Number.isInteger(r.lastSlot) && r.lastSlot >= 0 && r.lastSlot < 3 ? r.lastSlot : d.lastSlot,
  };
}

export function loadSettings(storage: StorageLike | null): Settings {
  try {
    const text = storage?.getItem(SETTINGS_KEY);
    return sanitizeSettings(text ? JSON.parse(text) : null);
  } catch {
    return defaultSettings();
  }
}

export function saveSettings(storage: StorageLike | null, s: Settings): void {
  try {
    storage?.setItem(SETTINGS_KEY, JSON.stringify(s));
  } catch {
    /* stockage plein ou indisponible */
  }
}
