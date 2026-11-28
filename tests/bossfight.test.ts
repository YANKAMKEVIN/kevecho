import { describe, expect, it } from 'vitest';
import { input } from '../src/core/input';
import type { Enemy, GameState } from '../src/core/types';
import { geomOf, solidAt } from '../src/sim/collision';
import { BOSS_STATS, bossInvulnerable } from '../src/sim/bosses';
import { step } from '../src/sim/game';
import { loadRoom } from '../src/sim/roomload';
import { getRoom } from '../src/world/world';
import { T } from '../src/world/tiles';
import { arena, CASES } from './arena';
import { run } from './helpers';

function startFight(c: (typeof CASES)[number]): { g: GameState; boss: Enemy } {
  const g = arena(c);
  for (let i = 0; i < 120 && !g.bossActive; i++) run(g, 1, {});
  const boss = g.enemies.find((e) => e.boss);
  if (!g.bossActive || !boss) throw new Error(`le combat contre ${c.id} ne démarre pas`);
  return { g, boss };
}

/** Garde Lio en vie et collée au flanc gauche du boss, face à lui. */
function hug(g: GameState, boss: Enemy): void {
  const p = g.player;
  p.invuln = 5;
  p.hp = g.progress.maxHp;
  p.x = boss.x - p.w - 6;
  p.y = boss.y + boss.h / 2 - p.h / 2;
  p.vx = 0;
  p.vy = 0;
  p.facing = 1;
}

describe('combats de boss', () => {
  for (const c of CASES) {
    it(`${BOSS_STATS[c.id].name} : les coups de Diapason l'entament, sauf quand il est protégé`, () => {
      const { g, boss } = startFight(c);
      const hp0 = boss.hp;
      let clangs = 0;
      for (let i = 0; i < 1500 && boss.hp === hp0; i++) {
        hug(g, boss);
        step(g, input({ attack: i % 2 === 0 }));
        clangs += g.events.filter((e) => e.type === 'clang').length;
        if (bossInvulnerable(boss)) expect(boss.hp).toBe(hp0);
      }
      expect(boss.hp).toBeLessThan(hp0);
      if (c.id === 'sourdine') expect(clangs).toBeGreaterThan(0); // carapace d'entrée
    });
  }

  it('la herse de l’arène se ferme pendant le combat et se rouvre après la victoire', () => {
    const { g, boss } = startFight(CASES[0] as (typeof CASES)[number]);
    const room = getRoom(g.roomId);
    const lock = g.tiles.findIndex((t) => t === T.Lock);
    expect(lock).toBeGreaterThanOrEqual(0);
    const tx = lock % room.w;
    const ty = Math.floor(lock / room.w);
    expect(solidAt(geomOf(g), tx, ty)).toBe(true);
    boss.hp = 0;
    run(g, 160, {});
    expect(g.bossActive).toBeNull();
    expect(solidAt(geomOf(g), tx, ty)).toBe(false);
  });

  it('le contact du boss blesse Lio', () => {
    const { g, boss } = startFight(CASES[0] as (typeof CASES)[number]);
    const hp = g.player.hp;
    for (let i = 0; i < 300 && g.player.hp === hp; i++) {
      g.player.x = boss.x + boss.w / 2 - g.player.w / 2;
      g.player.y = boss.y + boss.h / 2 - g.player.h / 2;
      run(g, 1, {});
    }
    expect(g.player.hp).toBeLessThan(hp);
    // Invulnérable juste après : pas de double peine.
    const after = g.player.hp;
    run(g, 5, {});
    expect(g.player.hp).toBe(after);
  });

  it('mourir face au boss : retour à la cloche, le boss revient avec toute sa vie', () => {
    const c = CASES[0] as (typeof CASES)[number];
    const { g, boss } = startFight(c);
    boss.hp = 3;
    g.player.hp = 0;
    run(g, 1, {});
    expect(g.mode).toBe('dead');
    run(g, 160, {});
    expect(g.mode).toBe('play');
    expect(g.roomId).toBe(g.progress.bellRoom);
    expect(g.progress.bosses[c.id]).toBeUndefined();
    expect(g.bossActive).toBeNull();
    expect(g.progress.deaths).toBe(1);
    expect(g.player.hp).toBe(g.progress.maxHp);
    const again = startFight(c);
    expect(again.boss.hp).toBe(BOSS_STATS[c.id].hp);
  });

  it('la Sourdine passe en seconde phase à mi-vie et l’annonce', () => {
    const { g, boss } = startFight(CASES[4] as (typeof CASES)[number]);
    for (let i = 0; i < 100; i++) {
      g.player.invuln = 5;
      run(g, 1, {}); // fin de l'entrée en scène
    }
    expect(boss.state).not.toBe('intro');
    expect(boss.d.phase).toBe(1);
    boss.d.shell = 0;
    boss.hp = Math.floor(boss.maxHp / 2);
    let announced = false;
    for (let i = 0; i < 5; i++) {
      g.player.invuln = 5;
      run(g, 1, {});
      announced ||= g.events.some((e) => e.type === 'phase');
    }
    expect(boss.d.phase).toBe(2);
    expect(announced).toBe(true);
  });

  it('revenir dans une arène vidée ne relance aucun combat', () => {
    const c = CASES[1] as (typeof CASES)[number];
    const { g, boss } = startFight(c);
    boss.d.shell = 0;
    boss.hp = 0;
    run(g, 200, {});
    expect(g.progress.bosses[c.id]).toBe(true);
    const id = g.roomId;
    loadRoom(g, 'sanct');
    loadRoom(g, id);
    run(g, 200, { right: true });
    expect(g.bossActive).toBeNull();
    expect(g.enemies.some((e) => e.boss)).toBe(false);
  });
});
