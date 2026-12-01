import { describe, expect, it } from 'vitest';
import type { Progress } from '../src/core/types';
import { newGame, newProgress } from '../src/sim/game';
import { createBoss } from '../src/sim/bosses';
import { allRooms } from '../src/world/world';
import { deathCause, duration, fragmentTotal, nextReward, performanceLine, VICTORY_TITLES, victoryTitle } from '../src/ui/praise';

function finished(extra: Partial<Progress> = {}): Progress {
  const p = newProgress();
  for (const a of ['elan', 'agrippe', 'echo', 'envol', 'plongeon'] as const) p.abilities[a] = true;
  for (const b of ['gardien', 'reine', 'leviathan', 'fondeur', 'sourdine'] as const) p.bosses[b] = true;
  return { ...p, playFrames: 60 * 60 * 95, deaths: 12, notes: 431, ...extra };
}

describe('mots de la victoire', () => {
  it('6 à 8 titres, tous différents', () => {
    expect(VICTORY_TITLES.length).toBeGreaterThanOrEqual(6);
    expect(VICTORY_TITLES.length).toBeLessThanOrEqual(8);
    expect(new Set(VICTORY_TITLES).size).toBe(VICTORY_TITLES.length);
  });

  it('le titre varie d’une partie à l’autre', () => {
    const seen = new Set<string>();
    for (let d = 1; d <= 40; d++) seen.add(victoryTitle(finished({ deaths: d, playFrames: 60 * 60 * (50 + d * 3) })));
    expect(seen.size).toBeGreaterThanOrEqual(5);
    for (const t of seen) expect(VICTORY_TITLES).toContain(t);
  });

  it('une partie sans chute est saluée comme telle', () => {
    expect(victoryTitle(finished({ deaths: 0 }))).toBe('Sans une seule chute');
    expect(performanceLine(finished({ deaths: 0 }))).toContain('sans une seule chute');
  });

  it('la phrase nomme le temps, les chutes et l’exploration', () => {
    const line = performanceLine(finished());
    expect(line).toContain('1 h 35');
    expect(line).toContain('12 chutes');
    expect(line).toMatch(/\d+ % de la cité explorée/);
    expect(performanceLine(finished({ deaths: 1 }))).toContain('en 1 chute :');
    expect(duration(60 * 60 * 47)).toBe('47 min');
  });

  it('la prochaine récompense dit ce qui reste à trouver, puis félicite à 100 %', () => {
    expect(fragmentTotal()).toBeGreaterThan(0);
    const reward = nextReward(finished());
    expect(reward).toContain(`${fragmentTotal()} fragments de vitalité`);
    expect(reward).toMatch(/salles à découvrir/);
    const all = finished();
    for (const r of allRooms()) all.visited[r.id] = true;
    for (let i = 0; i < fragmentTotal(); i++) all.fragments[`f${i}`] = true;
    expect(nextReward(all)).toContain('100 %');
  });
});

describe('raison de la chute', () => {
  it('piège du décor, gardien, ennemi proche ou repli', () => {
    const g = newGame(3);
    g.enemies = [];
    expect(deathCause(g)).toContain('cloches de vie');
    g.player.hazardTimer = 28;
    expect(deathCause(g)).toContain('Pointes');
    g.player.hazardTimer = 0;
    g.bossActive = 'gardien';
    expect(deathCause(g)).toContain("Le Gardien d'Ambre");
    g.bossActive = null;
    const boss = createBoss(g, 'reine', 10, 10, 40);
    g.enemies = [{ ...boss, boss: false, kind: 'chauvecloche', x: g.player.x + 8, y: g.player.y }];
    expect(deathCause(g)).toBe('Touchée par une chauvecloche : garde tes distances ou frappe la première.');
  });
});
