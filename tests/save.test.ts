import { describe, expect, it } from 'vitest';
import { checksum, completion, decode, encode, sanitize, SaveStore, SAVE_VERSION, slotKey, type StorageLike } from '../src/save/save';
import { newProgress } from '../src/sim/game';

class MemoryStorage implements StorageLike {
  map = new Map<string, string>();
  failNext = false;
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    if (this.failNext) {
      this.failNext = false;
      throw new Error('quota');
    }
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

function sample() {
  const p = newProgress();
  p.abilities = { elan: true, echo: true };
  p.bosses = { gardien: true };
  p.notes = 123;
  p.maxHp = 7;
  p.visited = { sanct: true, amb1: true };
  p.broken = { sanct: [12, 72] };
  p.bellRoom = 'amb3';
  p.bellX = 248;
  p.bellY = 208;
  return p;
}

describe('sauvegarde', () => {
  it('fait un aller-retour sans perte', () => {
    const p = sample();
    const r = decode(encode(p, 1000));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.progress).toEqual(p);
      expect(r.savedAt).toBe(1000);
      expect(r.migratedFrom).toBeNull();
    }
  });

  it('refuse une sauvegarde modifiée à la main (empreinte)', () => {
    const text = encode(sample()).replace('"notes":123', '"notes":999999');
    expect(decode(text)).toEqual({ ok: false, reason: 'checksum' });
  });

  it('refuse le JSON cassé, le vide et les versions du futur', () => {
    expect(decode('{pas du json')).toEqual({ ok: false, reason: 'json' });
    expect(decode(null)).toEqual({ ok: false, reason: 'empty' });
    expect(decode(JSON.stringify({ v: 1 }))).toEqual({ ok: false, reason: 'format' });
    const data = { notes: 1 };
    const future = JSON.stringify({ v: SAVE_VERSION + 1, savedAt: 0, checksum: checksum(JSON.stringify(data)), data });
    expect(decode(future)).toEqual({ ok: false, reason: 'version' });
  });

  it('migre une sauvegarde v1 (reliques en liste)', () => {
    const v1 = { relics: ['elan', 'agrippe', 'inconnue'], bosses: { gardien: true }, notes: 40, maxHp: 6, bellRoom: 'sanct' };
    const text = JSON.stringify({ v: 1, savedAt: 5, checksum: checksum(JSON.stringify(v1)), data: v1 });
    const r = decode(text);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.migratedFrom).toBe(1);
      expect(r.progress.abilities).toEqual({ elan: true, agrippe: true });
      expect(r.progress.talked).toEqual({});
      expect(r.progress.notes).toBe(40);
      expect(r.progress.tutorialDone).toBe(true);
    }
  });

  it('migre une sauvegarde v2 : partie déjà commencée, premier geste guidé considéré comme fait', () => {
    const v2 = { ...newProgress(), notes: 12 } as Record<string, unknown>;
    delete v2.tutorialDone;
    const r = decode(JSON.stringify({ v: 2, savedAt: 5, checksum: checksum(JSON.stringify(v2)), data: v2 }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.migratedFrom).toBe(2);
      expect(r.progress.tutorialDone).toBe(true);
      expect(r.progress.notes).toBe(12);
    }
  });

  it('une nouvelle partie garde le guidage tant que le premier geste n\'est pas fait', () => {
    expect(newProgress().tutorialDone).toBe(false);
    const r = decode(encode(newProgress()));
    expect(r.ok && r.progress.tutorialDone).toBe(false);
    const done = decode(encode({ ...newProgress(), tutorialDone: true }));
    expect(done.ok && done.progress.tutorialDone).toBe(true);
    expect(sanitize({ tutorialDone: 'oui' }).tutorialDone).toBe(false);
  });

  it('répare les champs aberrants', () => {
    const p = sanitize({
      abilities: { elan: true, triche: true, echo: 'oui' },
      notes: -50,
      maxHp: 999,
      bellRoom: 'salle_inexistante',
      broken: { sanct: [1, -3, 2.5, 'x'], nulle_part: [1] },
      visited: { sanct: true, fantome: true },
    });
    expect(p.abilities).toEqual({ elan: true });
    expect(p.notes).toBe(0);
    expect(p.maxHp).toBe(20);
    expect(p.bellRoom).toBe('sanct');
    expect(p.broken).toEqual({ sanct: [1] });
    expect(p.visited).toEqual({ sanct: true });
    expect(sanitize(42)).toEqual(newProgress());
  });

  it('garde une copie de secours et la restaure si la principale est corrompue', () => {
    const mem = new MemoryStorage();
    const store = new SaveStore(mem);
    const a = sample();
    expect(store.save(0, a, 1)).toBe(true);
    const b = { ...sample(), notes: 500 };
    expect(store.save(0, b, 2)).toBe(true);
    mem.map.set(slotKey(0), '{"v":2,"data":{}, "checksum":"0"'); // écriture coupée
    const r = store.load(0);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.fromBackup).toBe(true);
      expect(r.progress.notes).toBe(123);
    }
  });

  it("survit à un stockage plein ou absent", () => {
    const mem = new MemoryStorage();
    const store = new SaveStore(mem);
    mem.failNext = true;
    expect(store.save(1, sample())).toBe(false);
    const none = new SaveStore(null);
    expect(none.save(0, sample())).toBe(false);
    expect(none.load(0).ok).toBe(false);
  });

  it('isole les emplacements et sait les effacer', () => {
    const store = new SaveStore(new MemoryStorage());
    store.save(0, sample());
    expect(store.summary(0).exists).toBe(true);
    expect(store.summary(1).exists).toBe(false);
    store.remove(0);
    expect(store.summary(0).exists).toBe(false);
  });

  it('calcule la complétion', () => {
    expect(completion(newProgress())).toBe(0);
    const p = sample();
    expect(completion(p)).toBeGreaterThan(10);
    expect(completion(p)).toBeLessThan(60);
  });
});
