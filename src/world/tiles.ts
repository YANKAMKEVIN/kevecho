/** Codes de tuiles. */
export const T = {
  Empty: 0,
  Solid: 1,
  OneWay: 2,
  Spike: 3,
  Crystal: 4, // brisé par l'Écho
  Cracked: 5, // brisé par le Plongeon
  Water: 6, // eau profonde : dangereuse
  Gate: 7, // porte du Beffroi : s'ouvre quand quatre cloches chantent
  Lock: 8, // herse d'arène : solide pendant un combat de boss
  Breakable: 9, // mur fissuré : cède sous les coups de Diapason
} as const;
export type TileCode = (typeof T)[keyof typeof T];

const CHAR_TO_TILE: Record<string, TileCode> = {
  '#': T.Solid,
  '=': T.OneWay,
  '^': T.Spike,
  C: T.Crystal,
  K: T.Cracked,
  '~': T.Water,
  G: T.Gate,
  L: T.Lock,
  X: T.Breakable,
};

export function charToTile(ch: string): TileCode {
  return CHAR_TO_TILE[ch] ?? T.Empty;
}

/** Caractères d'entités : ils occupent une case vide. */
export const ENTITY_CHARS = new Set(['S', 'R', 'H', 'T', 'N', 'B', 'E', '@', 'r', 'b', 's', 'l', 'c', 'm', 'g', 'a', 'w', 'x']);

export function isSolidTile(t: number, gateOpen: boolean, lockActive: boolean): boolean {
  switch (t) {
    case T.Solid:
    case T.Crystal:
    case T.Cracked:
    case T.Breakable:
      return true;
    case T.Gate:
      return !gateOpen;
    case T.Lock:
      return lockActive;
    default:
      return false;
  }
}

export function isHazardTile(t: number): boolean {
  return t === T.Spike || t === T.Water;
}
