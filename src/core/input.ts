/** État des commandes pour une frame (boutons maintenus). */
export interface InputFrame {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  attack: boolean;
  dash: boolean;
  echo: boolean;
  heal: boolean;
}

export const INPUT_KEYS: readonly (keyof InputFrame)[] = [
  'left', 'right', 'up', 'down', 'jump', 'attack', 'dash', 'echo', 'heal',
];

export function emptyInput(): InputFrame {
  return { left: false, right: false, up: false, down: false, jump: false, attack: false, dash: false, echo: false, heal: false };
}

export function input(partial: Partial<InputFrame>): InputFrame {
  return { ...emptyInput(), ...partial };
}

/** Boutons pressés cette frame (front montant). */
export function pressed(cur: InputFrame, prev: InputFrame, out: InputFrame = emptyInput()): InputFrame {
  for (const k of INPUT_KEYS) out[k] = cur[k] && !prev[k];
  return out;
}

export function horizontal(i: InputFrame): -1 | 0 | 1 {
  return i.left === i.right ? 0 : i.left ? -1 : 1;
}
