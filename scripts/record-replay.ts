/**
 * Enregistre le rejeu de référence : le bot joue la partie complète et ses
 * entrées sont écrites dans tests/bot/partie-complete.replay.
 * À relancer (npm run replay:record) après tout changement volontaire de
 * gameplay ou de niveau qui désynchronise le rejeu.
 */
import { writeFileSync } from 'node:fs';
import { runBot } from '../src/bot/bot';
import { encodeReplay } from '../src/bot/replay';
import { newGame } from '../src/sim/game';

const SEED = 7;
const out = new URL('../tests/bot/partie-complete.replay', import.meta.url);
const r = runBot(newGame(SEED), 60 * 60 * 45, (_, label) => process.stdout.write(`… ${label}\n`));
if (!r.finished) {
  console.error(r.log.slice(-30).join('\n'));
  throw new Error('Le bot n’a pas terminé la partie : rejeu non enregistré.');
}
writeFileSync(out, encodeReplay({ seed: SEED, masks: r.masks }));
process.stdout.write(`Rejeu enregistré : ${r.masks.length} images (${Math.round(r.frames / 3600)} min de jeu).\n`);
