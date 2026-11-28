import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { decodeReplay, encodeReplay, inputMask, maskInput, playReplay } from '../../src/bot/replay';
import { input, INPUT_KEYS } from '../../src/core/input';
import { encode } from '../../src/save/save';
import { gameFromProgress, newGame } from '../../src/sim/game';

const TEXT = readFileSync(new URL('./partie-complete.replay', import.meta.url), 'utf8');
const HINT = 'Rejeu désynchronisé : si le gameplay ou un niveau a changé volontairement, relancer « npm run replay:record ».';

describe('rejeu enregistré', () => {
  it('format : masques et plages font l’aller-retour', () => {
    for (const k of INPUT_KEYS) expect(maskInput(inputMask(input({ [k]: true })))[k]).toBe(true);
    const r = { seed: 3, masks: [0, 0, 0, 5, 5, 1, 0, 511, 511] };
    expect(decodeReplay(encodeReplay(r))).toEqual(r);
    expect(() => decodeReplay('autre-format 1 1\n0')).toThrow();
    expect(() => decodeReplay(encodeReplay(r).replace(' 9\n', ' 10\n'))).toThrow(/tronqué/);
  });

  it('la partie complète enregistrée se termine : 5 reliques, 5 boss, Grand Carillon', () => {
    const replay = decodeReplay(TEXT);
    const g = newGame(replay.seed);
    const r = playReplay(g, replay);
    expect(r.finished, HINT).toBe(true);
    expect(r.frames, HINT).toBe(replay.masks.length);
    expect(Object.keys(g.progress.abilities).sort()).toEqual(['agrippe', 'echo', 'elan', 'envol', 'plongeon']);
    expect(Object.keys(g.progress.bosses).sort()).toEqual(['fondeur', 'gardien', 'leviathan', 'reine', 'sourdine']);
  });

  it('une sauvegarde prise en cours de route se recharge et la partie continue', () => {
    // On rejoue jusqu'au premier repos après le Gardien, on sauvegarde, on recharge.
    const replay = decodeReplay(TEXT);
    const g = newGame(replay.seed);
    let saved: string | null = null;
    for (const m of replay.masks) {
      playReplay(g, { seed: replay.seed, masks: [m] });
      if (g.saveRequested) {
        g.saveRequested = false;
        if (g.progress.abilities.elan) {
          saved = encode(g.progress);
          break;
        }
      }
    }
    expect(saved).not.toBeNull();
    const back = gameFromProgress(JSON.parse(saved as string).data);
    expect(back.progress.abilities.elan).toBe(true);
    expect(back.progress.bosses.gardien).toBe(true);
    expect(back.mode).toBe('play');
  });
});
