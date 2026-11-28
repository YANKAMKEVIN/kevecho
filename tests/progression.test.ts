import { describe, expect, it } from 'vitest';
import { policies, simulate, type Policy } from '../src/bot/planner';
import { input } from '../src/core/input';
import { TILE } from '../src/core/constants';
import type { AbilityId, GameState } from '../src/core/types';
import { analyseProgression, deadEnds, INTENDED_ORDER } from '../src/world/analysis/progression';
import { AIR_JUMP_ROWS, DASH_TILES, JUMP_ROWS, POGO_ROWS, RISE_SIDE, UP_TRANSITION_ROWS, WALL_JUMP_ROWS } from '../src/world/analysis/reach';
import { setup } from './helpers';

/**
 * Analyse de graphe de la carte : on rejoue la progression avec un modèle
 * de déplacement généreux (il surestime ce que Lio peut faire). Ce qui est
 * inatteignable pour le modèle l'est donc en jeu : les portes tiennent. Le
 * bot (tests/bot) prouve de son côté que tout reste faisable avec le vrai moteur.
 */
describe('analyse de progression', () => {
  const report = analyseProgression();

  it('les bornes du modèle découlent de la vraie physique', () => {
    expect(JUMP_ROWS).toBe(4);
    expect(AIR_JUMP_ROWS).toBe(4);
    expect(WALL_JUMP_ROWS).toBe(5);
    expect(RISE_SIDE).toBe(3);
    expect(DASH_TILES).toBe(4);
    expect(UP_TRANSITION_ROWS).toBe(6);
    expect(POGO_ROWS).toBe(4);
  });

  it("la partie se termine dans l'ordre prévu", () => {
    expect(report.finished).toBe(true);
    expect(report.order).toEqual([...INTENDED_ORDER]);
  });

  it('chaque capacité ouvre exactement la suite prévue, au rebond près', () => {
    // Libertés : le Léviathan peut être affronté avant de prendre l'Envol, et
    // l'Agrippe peut être prise avant le Gardien en attirant le sporelin du
    // Gouffre des Spores dans les pics pour rebondir dessus (voir tests/pogo.test.ts).
    expect(report.stages.map((s) => [...s.available].sort())).toEqual([
      ['agrippe', 'gardien'],
      ['agrippe'],
      ['reine'],
      ['envol', 'leviathan'],
      ['leviathan'],
      ['fondeur'],
      ['sourdine'],
    ]);
  });

  it('sans rebond sur les ennemis, aucun raccourci', () => {
    const plain = analyseProgression(INTENDED_ORDER, { pogo: false, traps: false });
    expect(plain.stages.map((s) => [...s.available].sort())).toEqual([
      ['gardien'],
      ['agrippe'],
      ['reine'],
      ['envol', 'leviathan'],
      ['leviathan'],
      ['fondeur'],
      ['sourdine'],
    ]);
  });

  it('le Beffroi reste fermé tant que quatre gardiens ne sont pas tombés', () => {
    for (const s of report.stages.slice(0, -1)) {
      expect(s.rooms.some((r) => r.startsWith('bef')), `après ${s.done.join(',')}`).toBe(false);
    }
    expect(report.stages.at(-1)?.rooms).toContain('befB');
  });

  it("aucune position atteignable n'est un piège sans retour, à aucune étape", () => {
    for (const s of report.stages) expect(s.traps, `après ${s.done.join(',') || 'le début'}`).toEqual({});
  });

  it("aucun ordre de progression ne mène à une impasse", () => {
    const r = deadEnds();
    expect(r.explored).toBeGreaterThanOrEqual(INTENDED_ORDER.length + 1);
    expect(r.deadEnds).toEqual([]);
  });

  it('ni impasse pour qui ne rebondit jamais sur les ennemis', () => {
    expect(deadEnds({ pogo: false }).deadEnds).toEqual([]);
  });
});

/** Recherche avec le vrai moteur, en traversant les salles, d'un état qui vérifie `goal`. */
function realSearch(start: GameState, goal: (g: GameState) => boolean, maxNodes = 4000): boolean {
  const key = (g: GameState): string => `${g.roomId}|${Math.round(g.player.x / 4)}|${Math.round(g.player.y / 4)}|${g.player.onGround ? 1 : 0}|${g.player.wallDir}`;
  const queue = [start];
  const seen = new Set([key(start)]);
  for (let i = 0; i < queue.length && i < maxNodes; i++) {
    const g = queue[i] as GameState;
    // En l'air (après un passage vers le haut), on garde aussi le saut enfoncé
    // pour profiter de l'élan donné par la transition.
    const extra: Policy[] = g.player.onGround ? [] : [-1, 0, 1].flatMap((d) => [6, 14].map((n): Policy => (f) => input({ jump: true, left: d < 0 && f >= n - 6, right: d > 0 && f >= n - 6 })));
    for (const pol of [...policies(g), ...extra]) {
      const r = simulate(g, pol);
      if (!r.ok) continue;
      if (goal(r.g)) return true;
      const k = key(r.g);
      if (seen.has(k)) continue;
      seen.add(k);
      queue.push(r.g);
    }
  }
  return false;
}

describe('remonter des puits avec le vrai moteur', () => {
  const cases: { name: string; room: string; x: number; feet: number; to: string; abilities: AbilityId[] }[] = [
    { name: "Veine Profonde → Puits des Mineurs, sans capacité (élan du passage vers le haut)", room: 'amb4', x: 21, feet: 4, to: 'amb2', abilities: [] },
    { name: 'Clairière Bleue (cloche de repos) → Racines Suspendues avec la seule Ruée (piège corrigé)', room: 'fonS', x: 6, feet: 14, to: 'fon2', abilities: ['elan'] },
  ];
  for (const c of cases) {
    it(c.name, () => {
      const g = setup({ room: c.room, x: c.x * TILE, feet: c.feet * TILE, abilities: c.abilities, bosses: ['gardien'] });
      // Debout sur le sol de la salle du dessus (rangée 29, au-dessus du plancher en 30), hors du puits.
      const ok = realSearch(g, (s) => s.roomId === c.to && s.player.onGround && s.player.y + s.player.h <= 30 * TILE + 1);
      expect(ok).toBe(true);
    });
  }
});
