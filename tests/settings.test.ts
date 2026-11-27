import { describe, expect, it } from 'vitest';
import { defaultSettings, loadSettings, sanitizeSettings, saveSettings, SETTINGS_KEY } from '../src/ui/settings';
import { formatTime } from '../src/ui/menus';

function memory(): { getItem(k: string): string | null; setItem(k: string, v: string): void; removeItem(k: string): void; data: Map<string, string> } {
  const data = new Map<string, string>();
  return { data, getItem: (k) => data.get(k) ?? null, setItem: (k, v) => void data.set(k, v), removeItem: (k) => void data.delete(k) };
}

describe('réglages', () => {
  it('valeurs par défaut si rien n\'est enregistré', () => {
    expect(loadSettings(memory())).toEqual(defaultSettings());
    expect(loadSettings(null)).toEqual(defaultSettings());
  });

  it('aller-retour fidèle', () => {
    const s = memory();
    const v = { ...defaultSettings(), music: 0.25, touch: 'on' as const, lastSlot: 2, shake: false };
    saveSettings(s, v);
    expect(loadSettings(s)).toEqual(v);
  });

  it('ignore les valeurs corrompues ou hors bornes', () => {
    const r = sanitizeSettings({ music: 7, sfx: 'fort', vibrate: 'oui', touch: 'parfois', quality: 'ultra', lastSlot: 9 });
    expect(r.music).toBe(1);
    expect(r.sfx).toBe(defaultSettings().sfx);
    expect(r.vibrate).toBe(true);
    expect(r.touch).toBe('auto');
    expect(r.quality).toBe('auto');
    expect(r.lastSlot).toBe(0);
  });

  it('JSON illisible : réglages par défaut', () => {
    const s = memory();
    s.data.set(SETTINGS_KEY, '{oups');
    expect(loadSettings(s)).toEqual(defaultSettings());
  });

  it('stockage qui refuse l\'écriture : pas d\'exception', () => {
    const s = { getItem: () => null, setItem: () => { throw new Error('plein'); }, removeItem: () => {} };
    expect(() => saveSettings(s, defaultSettings())).not.toThrow();
  });
});

describe('affichage du temps de jeu', () => {
  it('minutes et heures', () => {
    expect(formatTime(0)).toBe('0 min 00');
    expect(formatTime(60 * 75)).toBe('1 min 15');
    expect(formatTime(60 * 3600 * 2 + 60 * 60 * 5)).toBe('2 h 05');
  });
});
