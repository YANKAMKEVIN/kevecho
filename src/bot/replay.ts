import { emptyInput, INPUT_KEYS, type InputFrame } from '../core/input';
import type { GameState } from '../core/types';
import { step } from '../sim/game';

/**
 * Rejeu enregistré : la suite exacte des entrées d'une partie, compressée par
 * plages (« masque*nombre » en base 36). La simulation étant déterministe, la
 * rejouer depuis la même graine redonne exactement la même partie.
 */
export const REPLAY_FORMAT = 'kevecho-replay-1';

export function inputMask(i: InputFrame): number {
  let m = 0;
  INPUT_KEYS.forEach((k, b) => {
    if (i[k]) m |= 1 << b;
  });
  return m;
}

export function maskInput(m: number, out: InputFrame = emptyInput()): InputFrame {
  INPUT_KEYS.forEach((k, b) => {
    out[k] = (m & (1 << b)) !== 0;
  });
  return out;
}

export interface Replay {
  seed: number;
  /** Masques d'entrées, une valeur par image. */
  masks: number[];
}

export function encodeReplay(r: Replay): string {
  const runs: string[] = [];
  let i = 0;
  while (i < r.masks.length) {
    const m = r.masks[i] as number;
    let n = 1;
    while (r.masks[i + n] === m) n++;
    runs.push(n === 1 ? m.toString(36) : `${m.toString(36)}*${n.toString(36)}`);
    i += n;
  }
  return `${REPLAY_FORMAT} ${r.seed} ${r.masks.length}\n${runs.join(' ')}\n`;
}

export function decodeReplay(text: string): Replay {
  const [head = '', body = ''] = text.trim().split('\n');
  const [format, seed, count] = head.split(' ');
  if (format !== REPLAY_FORMAT) throw new Error(`Format de rejeu inconnu : ${format}`);
  const masks: number[] = [];
  for (const tok of body.split(' ')) {
    if (!tok) continue;
    const [m, n] = tok.split('*');
    const mask = parseInt(m as string, 36);
    const times = n ? parseInt(n, 36) : 1;
    if (!Number.isFinite(mask) || !Number.isFinite(times)) throw new Error(`Rejeu illisible : « ${tok} »`);
    for (let k = 0; k < times; k++) masks.push(mask);
  }
  if (masks.length !== Number(count)) throw new Error(`Rejeu tronqué : ${masks.length} images au lieu de ${count}`);
  return { seed: Number(seed), masks };
}

/** Rejoue les entrées sur une partie ; s'arrête à la fin du jeu. */
export function playReplay(g: GameState, r: Replay): { frames: number; finished: boolean } {
  const frame = emptyInput();
  let n = 0;
  for (const m of r.masks) {
    step(g, maskInput(m, frame));
    n++;
    if (g.mode === 'ending') break;
  }
  return { frames: n, finished: g.mode === 'ending' };
}
