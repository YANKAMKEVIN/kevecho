import { describe, expect, it } from 'vitest';
import { COMBAT, TILE } from '../src/core/constants';
import { T } from '../src/world/tiles';
import { getRoom } from '../src/world/world';
import { createEnemy } from '../src/sim/enemies';
import { gateOpen } from '../src/sim/collision';
import { run, setup, tap } from './helpers';

describe('combat', () => {
  it('trois frappes viennent à bout d\'une Rampemousse et lâchent des notes', () => {
    const g = setup();
    const p = g.player;
    const e = createEnemy(g, 'rampemousse', Math.floor((p.x + 26) / TILE), 13);
    e.x = p.x + p.w + 4;
    g.enemies = [e];
    for (let i = 0; i < 4 && g.enemies.includes(e); i++) {
      p.facing = 1;
      tap(g, { attack: true }, COMBAT.attackCooldown + 2);
    }
    expect(e.hp).toBeLessThanOrEqual(0);
    expect(g.player.resonance).toBeGreaterThanOrEqual(3);
    run(g, 120, {});
    expect(g.progress.notes).toBeGreaterThan(0);
  });

  it('un contact coûte une cloche puis rend invulnérable un moment', () => {
    const g = setup();
    const p = g.player;
    const hp = p.hp;
    const e = createEnemy(g, 'rampemousse', 0, 13);
    e.x = p.x;
    e.y = p.y + p.h - e.h;
    g.enemies = [e];
    run(g, 2, {});
    expect(p.hp).toBe(hp - 1);
    e.x = p.x;
    e.y = p.y + p.h - e.h;
    run(g, 2, {});
    expect(p.hp).toBe(hp - 1);
  });

  it('le soin consomme 3 de résonance et rend une cloche', () => {
    const g = setup();
    g.player.hp = 2;
    g.player.resonance = 5;
    run(g, COMBAT.healFrames + 2, { heal: true });
    expect(g.player.hp).toBe(3);
    expect(g.player.resonance).toBe(2);
  });

  it('le soin est impossible sans assez de résonance', () => {
    const g = setup();
    g.player.hp = 2;
    g.player.resonance = 2;
    run(g, COMBAT.healFrames + 2, { heal: true });
    expect(g.player.hp).toBe(2);
  });

  it('à zéro cloche, Lio revient à la dernière cloche sonnée', () => {
    const g = setup({ room: 'amb1', x: 200 });
    g.player.hp = 1;
    g.player.invuln = 0;
    const e = createEnemy(g, 'rampemousse', 0, 13);
    e.x = g.player.x;
    e.y = g.player.y + g.player.h - e.h;
    g.enemies = [e];
    run(g, 3, {});
    expect(g.mode).toBe('dead');
    run(g, 160, {});
    expect(g.mode).toBe('play');
    expect(g.roomId).toBe(g.progress.bellRoom);
    expect(g.player.hp).toBe(g.progress.maxHp);
    expect(g.progress.deaths).toBe(1);
  });

  it('l\'Écho brise les Cristaux Sourds et la destruction est mémorisée', () => {
    const g = setup({ abilities: ['echo'] });
    const room = getRoom('sanct');
    const crystals = (): number => g.tiles.filter((t) => t === T.Crystal).length;
    const before = crystals();
    expect(before).toBeGreaterThan(0);
    const idx = g.tiles.indexOf(T.Crystal);
    g.player.x = (idx % room.w) * TILE;
    run(g, 2, {});
    tap(g, { echo: true }, 2);
    expect(crystals()).toBeLessThan(before);
    expect(g.progress.broken.sanct?.length).toBeGreaterThan(0);
  });

  it('sans l\'Écho, les cristaux résistent', () => {
    const g = setup();
    const before = g.tiles.filter((t) => t === T.Crystal).length;
    tap(g, { echo: true }, 2);
    expect(g.tiles.filter((t) => t === T.Crystal).length).toBe(before);
  });

  it('le Plongeon fracasse le sol fissuré', () => {
    const g = setup({ room: 'aq2', x: 6 * TILE + 8, feet: 14 * TILE, abilities: ['elan', 'plongeon'] });
    const cracked = (): number => g.tiles.filter((t) => t === T.Cracked).length;
    const before = cracked();
    expect(before).toBeGreaterThan(0);
    run(g, 14, { jump: true });
    run(g, 2, {});
    run(g, 30, { down: true, dash: true });
    expect(cracked()).toBeLessThan(before);
  });

  it('la porte du Beffroi ne s\'ouvre qu\'après quatre cloches', () => {
    const g = setup();
    expect(gateOpen(g)).toBe(false);
    g.progress.bosses = { gardien: true, reine: true, leviathan: true };
    expect(gateOpen(g)).toBe(false);
    g.progress.bosses.fondeur = true;
    expect(gateOpen(g)).toBe(true);
  });
});

describe('objets', () => {
  it('une relique au sol ne disparaît jamais, contrairement aux notes', async () => {
    const { setup: s, run: r } = await import('./helpers');
    const g = s();
    g.pickups.push({ id: 999, kind: 'relic', ability: 'envol', x: 20, y: 20, vx: 0, vy: 0, value: 1, age: 0 });
    g.pickups.push({ id: 998, kind: 'note', x: 40, y: 20, vx: 0, vy: 0, value: 1, age: 0 });
    r(g, 4000, {});
    expect(g.pickups.some((p) => p.id === 999)).toBe(true);
    expect(g.pickups.some((p) => p.id === 998)).toBe(false);
  });
});
