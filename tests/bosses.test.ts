import { describe, expect, it } from 'vitest';
import { BOSS_STATS, bossInvulnerable } from '../src/sim/bosses';
import { arena, CASES } from './arena';
import { run } from './helpers';

describe('boss', () => {
  for (const c of CASES) {
    it(`${BOSS_STATS[c.id].name} : combat, attaques, victoire et récompense`, () => {
      const g = arena(c);
      for (let i = 0; i < 120 && !g.bossActive; i++) run(g, 1, {});
      expect(g.bossActive).toBe(c.id);
      const boss = g.enemies.find((e) => e.boss);
      expect(boss).toBeDefined();
      if (!boss) return;
      // Le boss attaque : on laisse tourner l'IA, Lio rendu invulnérable.
      const states = new Set<string>();
      let threats = 0;
      for (let i = 0; i < 900; i++) {
        g.player.invuln = 5;
        g.player.hp = g.progress.maxHp;
        run(g, 1, {});
        states.add(boss.state);
        threats += g.projectiles.length > 0 ? 1 : 0;
      }
      expect(states.size).toBeGreaterThanOrEqual(3);
      expect(threats + states.size).toBeGreaterThan(3);
      // Victoire.
      boss.d.shell = 0;
      boss.hp = 0;
      run(g, 160, {});
      expect(g.progress.bosses[c.id]).toBe(true);
      expect(g.bossActive).toBeNull();
      if (c.reward) {
        const relic = g.pickups.find((p) => p.kind === 'relic');
        if (relic) {
          expect(relic.ability).toBe(c.reward);
          g.player.x = relic.x - g.player.w / 2;
          g.player.y = relic.y - g.player.h / 2;
          run(g, 5, {});
        }
        // Ramassée (au besoin d'elle-même si Lio se tenait dessus).
        expect(g.progress.abilities[c.reward]).toBe(true);
      }
      if (c.id === 'sourdine') expect(g.pickups.some((p) => p.kind === 'carillon')).toBe(true);
    });
  }

  it('la Sourdine en carapace ignore les coups jusqu\'à l\'Écho', () => {
    const g = arena(CASES[4] as (typeof CASES)[number]);
    for (let i = 0; i < 120 && !g.bossActive; i++) run(g, 1, {});
    const boss = g.enemies.find((e) => e.boss);
    if (!boss) throw new Error('pas de boss');
    run(g, 100, {});
    boss.d.shell = 1;
    expect(bossInvulnerable(boss)).toBe(true);
    boss.d.shell = 0;
    expect(bossInvulnerable(boss)).toBe(false);
  });

  it('une fois vaincu, un boss ne revient pas', () => {
    const c = CASES[0] as (typeof CASES)[number];
    const g = arena({ ...c, bosses: ['gardien'] });
    run(g, 200, { right: true });
    expect(g.bossActive).toBeNull();
    expect(g.enemies.some((e) => e.boss)).toBe(false);
  });
});
