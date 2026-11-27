import { describe, expect, it } from 'vitest';
import { roomExits } from '../src/bot/bot';
import { geomOf, rectHitsSolid } from '../src/sim/collision';
import { checkTransition, loadRoom } from '../src/sim/roomload';
import { allRooms, getRoom } from '../src/world/world';
import { T } from '../src/world/tiles';
import { setup } from './helpers';

describe('passages entre salles', () => {
  const exits = roomExits();
  for (const def of allRooms()) {
    for (const e of exits.get(def.id) ?? []) {
      it(`${def.id} → ${e.to}`, () => {
        const g = setup({ abilities: ['elan', 'agrippe', 'echo', 'envol', 'plongeon'], bosses: ['gardien', 'reine', 'leviathan', 'fondeur'] });
        loadRoom(g, def.id);
        const p = g.player;
        p.x = e.x - p.w / 2;
        p.y = e.y - p.h / 2;
        // Obstacles cassables (cristaux, sol fissuré) déjà brisés, comme en jeu.
        for (const r of allRooms()) {
          const tiles = getRoom(r.id).tiles;
          g.progress.broken[r.id] = tiles.flatMap((t, i) => (t === T.Crystal || t === T.Cracked ? [i] : []));
        }
        loadRoom(g, def.id);
        expect(checkTransition(g)).toBe(true);
        expect(g.roomId).toBe(e.to);
        // Lio arrive dans un espace libre (pas coincé dans la roche).
        expect(rectHitsSolid(geomOf(g), { x: p.x, y: p.y, w: p.w, h: p.h })).toBe(false);
      });
    }
  }

  it('un passage obstrué de l\'autre côté ne fait pas changer de salle', () => {
    const g = setup();
    loadRoom(g, 'aq1');
    const e = (exits.get('aq1') ?? []).find((x) => x.to === 'sanct');
    if (!e) throw new Error('pas de sortie aq1 > sanct');
    g.player.x = e.x - g.player.w / 2;
    g.player.y = e.y - g.player.h / 2;
    expect(checkTransition(g)).toBe(false);
    expect(g.roomId).toBe('aq1');
  });

  it('le point exact du bord ne renvoie jamais dans la même salle', () => {
    const g = setup();
    loadRoom(g, 'fon4');
    g.player.x = -g.player.w / 2 - 1e-12;
    g.player.y = 28 * 16;
    expect(checkTransition(g)).toBe(true);
    expect(g.roomId).toBe('fon3');
  });
});
