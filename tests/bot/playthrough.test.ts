import { describe, expect, it } from 'vitest';
import { runBotAsync } from '../../src/bot/bot';
import { playReplay } from '../../src/bot/replay';
import { newGame } from '../../src/sim/game';

/**
 * Parcours complet : un bot joue toute la partie avec de vraies entrées
 * (planification sur la simulation réelle) et doit atteindre la fin.
 */
describe('parcours complet automatisé', () => {
  it('le bot termine Résonance : 5 reliques, 5 boss, Grand Carillon', async () => {
    const g = newGame(7);
    const r = await runBotAsync(g, 60 * 60 * 45);
    console.log(`fin en ${Math.round(r.frames / 3600)} min de jeu, ${r.deaths} chute(s)`);
    if (!r.finished) console.log(r.log.slice(-40).join('\n'));
    expect(r.finished).toBe(true);
    expect(Object.keys(g.progress.abilities).sort()).toEqual(['agrippe', 'echo', 'elan', 'envol', 'plongeon']);
    expect(Object.keys(g.progress.bosses).sort()).toEqual(['fondeur', 'gardien', 'leviathan', 'reine', 'sourdine']);
    // Un joueur humain mettrait bien plus ; le bot doit rester sous 45 minutes de jeu.
    expect(r.frames).toBeLessThan(60 * 60 * 45);
    // Déterminisme : rejouer les mêmes entrées depuis la même graine redonne la même partie.
    const again = newGame(7);
    const rep = playReplay(again, { seed: 7, masks: r.masks });
    expect(rep.finished).toBe(true);
    expect(again.frame).toBe(g.frame);
    expect(again.progress).toEqual(g.progress);
  });
});
