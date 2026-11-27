/** Générateur pseudo-aléatoire déterministe (mulberry32), état sérialisable. */
export function nextRandom(state: { seed: number }): number {
  let t = (state.seed = (state.seed + 0x6d2b79f5) | 0);
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function randRange(state: { seed: number }, min: number, max: number): number {
  return min + nextRandom(state) * (max - min);
}

export function randInt(state: { seed: number }, min: number, maxInclusive: number): number {
  return Math.floor(randRange(state, min, maxInclusive + 1));
}
