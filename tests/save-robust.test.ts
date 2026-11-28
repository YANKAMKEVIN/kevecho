import { afterEach, describe, expect, it, vi } from 'vitest';
import { browserStorage, checksum, decode, encode, SaveStore, slotKey, type StorageLike } from '../src/save/save';
import { geomOf, rectHitsSolid } from '../src/sim/collision';
import { gameFromProgress, newGame, newProgress } from '../src/sim/game';
import { spawnPos } from '../src/sim/roomload';
import { allRooms, getRoom } from '../src/world/world';
import { T } from '../src/world/tiles';
import { run } from './helpers';

class Mem implements StorageLike {
  map = new Map<string, string>();
  getItem(k: string): string | null {
    return this.map.get(k) ?? null;
  }
  setItem(k: string, v: string): void {
    this.map.set(k, v);
  }
  removeItem(k: string): void {
    this.map.delete(k);
  }
}

const v1 = (data: Record<string, unknown>): string => JSON.stringify({ v: 1, savedAt: 1, checksum: checksum(JSON.stringify(data)), data });
const sanctBell = spawnPos('sanct', 'S') as { x: number; y: number };

/** Reprend la partie depuis le texte sauvegardé et vérifie que Lio est debout, hors de la roche. */
function resume(text: string) {
  const r = decode(text);
  if (!r.ok) throw new Error(`sauvegarde refusée : ${r.reason}`);
  const g = gameFromProgress(r.progress);
  run(g, 10, {});
  expect(g.mode).toBe('play');
  expect(rectHitsSolid(geomOf(g), g.player)).toBe(false);
  expect(g.player.onGround).toBe(true);
  return g;
}

describe('points de sauvegarde', () => {
  const bells = allRooms().flatMap((r) => getRoom(r.id).spawns.filter((s) => s.ch === 'S').map((s) => ({ room: r.id, index: s.index })));

  it('il y a des cloches dans plusieurs régions', () => {
    expect(bells.length).toBeGreaterThanOrEqual(5);
  });

  for (const b of bells) {
    it(`se reposer à la cloche de ${b.room} puis recharger y fait réapparaître Lio`, () => {
      const g = newGame(3);
      const spot = spawnPos(b.room, 'S', b.index) as { x: number; y: number };
      g.progress.bosses = { gardien: true, reine: true, leviathan: true, fondeur: true };
      g.progress.abilities = { elan: true, agrippe: true, echo: true, envol: true, plongeon: true };
      // Lio se tient devant la cloche et appuie sur Haut.
      const h = gameFromProgress({ ...g.progress, bellRoom: b.room, bellX: spot.x, bellY: spot.y });
      h.player.hp = 1;
      run(h, 4, {});
      run(h, 1, { up: true });
      expect(h.saveRequested).toBe(true);
      expect(h.player.hp).toBe(h.progress.maxHp);
      expect(h.progress.bellRoom).toBe(b.room);
      const back = resume(encode(h.progress));
      expect(back.roomId).toBe(b.room);
      expect(Math.abs(back.player.x + back.player.w / 2 - spot.x)).toBeLessThan(2);
    });
  }

  it('une sauvegarde v1 sans coordonnées de cloche reprend à la cloche du Sanctuaire', () => {
    const g = resume(v1({ relics: ['elan'], bellRoom: 'sanct', notes: 3 }));
    expect(g.roomId).toBe('sanct');
    expect(g.progress.bellX).toBe(sanctBell.x);
    expect(g.progress.abilities).toEqual({ elan: true });
  });

  it('des coordonnées trafiquées (Lio dans la roche) sont ramenées sur la cloche', () => {
    const p = { ...newProgress(), bellRoom: 'amb3', bellX: 0, bellY: 0 };
    const g = resume(encode(p));
    expect(g.roomId).toBe('amb3');
    expect(g.progress.bellX).toBe((spawnPos('amb3', 'S') as { x: number }).x);
  });

  it('une salle sans cloche ou inconnue renvoie au Sanctuaire', () => {
    for (const bellRoom of ['amb1', 'nulle_part']) {
      const g = resume(encode({ ...newProgress(), bellRoom, bellX: 100, bellY: 100 }));
      expect(g.roomId).toBe('sanct');
      expect(g.progress.bellY).toBe(sanctBell.y);
    }
  });

  it('les obstacles brisés le restent après rechargement', () => {
    const g = newGame(1);
    const crystal = getRoom('sanct').tiles.findIndex((t) => t === T.Crystal);
    g.progress.broken = { sanct: [crystal] };
    const back = resume(encode(g.progress));
    expect(crystal).toBeGreaterThan(0);
    expect(back.tiles[crystal]).toBe(T.Empty);
  });
});

describe('stockage', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('localStorage inaccessible (navigation privée, iframe) : pas de stockage, pas de plantage', () => {
    vi.stubGlobal('localStorage', {
      getItem: () => null,
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {},
    });
    expect(browserStorage()).toBeNull();
    const store = new SaveStore(browserStorage());
    expect(store.save(0, newProgress())).toBe(false);
    expect(store.summary(0).exists).toBe(false);
    expect(() => store.remove(0)).not.toThrow();
  });

  it('localStorage fonctionnel : il est utilisé', () => {
    vi.stubGlobal('localStorage', new Mem());
    expect(browserStorage()).not.toBeNull();
  });

  it('lecture qui lève une exception : chargement refusé proprement', () => {
    const broken: StorageLike = {
      getItem: () => {
        throw new Error('disque');
      },
      setItem: () => {},
      removeItem: () => {},
    };
    const store = new SaveStore(broken);
    expect(store.load(0)).toEqual({ ok: false, reason: 'empty' });
    expect(store.save(0, newProgress())).toBe(false);
  });

  it('principale et secours toutes deux corrompues : on le dit, puis une nouvelle sauvegarde repart', () => {
    const mem = new Mem();
    const store = new SaveStore(mem);
    store.save(0, newProgress(), 1);
    store.save(0, { ...newProgress(), notes: 9 }, 2);
    mem.map.set(slotKey(0), 'pas du json');
    mem.map.set(`${slotKey(0)}.bak`, '{"v":2,"checksum":"0","data":{}}');
    const r = store.load(0);
    expect(r.ok).toBe(false);
    expect(store.summary(0).exists).toBe(false);
    expect(store.save(0, { ...newProgress(), notes: 42 }, 3)).toBe(true);
    const again = store.load(0);
    expect(again.ok && again.progress.notes).toBe(42);
    // La copie corrompue n'a pas écrasé le secours par une autre copie corrompue.
    expect(mem.map.get(`${slotKey(0)}.bak`)).toBe('{"v":2,"checksum":"0","data":{}}');
  });

  it('une sauvegarde lisible mais aux types faux est réparée, pas refusée', () => {
    const data = { abilities: 'tout', bosses: [1, 2], notes: 'beaucoup', maxHp: null, visited: 5 };
    const r = decode(JSON.stringify({ v: 2, savedAt: 'hier', checksum: checksum(JSON.stringify(data)), data }));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.progress.abilities).toEqual({});
      expect(r.progress.notes).toBe(0);
      expect(r.progress.maxHp).toBe(newProgress().maxHp);
      expect(r.savedAt).toBe(0);
    }
  });

  it('l’empreinte change au moindre caractère', () => {
    expect(checksum('{"notes":1}')).not.toBe(checksum('{"notes":2}'));
    expect(checksum('é')).toMatch(/^[0-9a-f]{8}$/);
  });
});
