import { PHYS, TILE } from '../../core/constants';
import { T } from '../tiles';
import { tileRules, type Kit, type WorldGrid } from './grid';

/**
 * Atteignabilité « généreuse » à l'échelle des tuiles.
 *
 * Lio (10×22 px) occupe une colonne et deux rangées de tuiles. On relie les
 * cases où elle peut se tenir debout par des mouvements aériens bornés par la
 * vraie physique (hauteur de saut, portée horizontale pendant une chute,
 * ruée, double saut, saut mural). Chaque borne est arrondie vers le haut :
 * le modèle sur-approxime ce qu'un joueur peut faire. « Inatteignable » ici
 * veut donc dire inatteignable en jeu, ce qui prouve que les portes de
 * progression tiennent. La faisabilité réelle, elle, est prouvée par le bot
 * qui joue avec le vrai moteur.
 */

/** Rangées gagnées par un saut depuis le sol : v² / 2g (pieds alignés sur la tuile). */
export const JUMP_ROWS = Math.floor((PHYS.jumpVel * PHYS.jumpVel) / (2 * PHYS.gravity) / TILE);
/** Double saut et saut mural partent d'une hauteur quelconque : arrondi vers le haut. */
export const AIR_JUMP_ROWS = Math.ceil((PHYS.airJumpVel * PHYS.airJumpVel) / (2 * PHYS.gravity) / TILE);
export const WALL_JUMP_ROWS = Math.ceil((PHYS.wallJumpVy * PHYS.wallJumpVy) / (2 * PHYS.gravity) / TILE);
/** Pas latéraux possibles pendant une montée complète (vitesse de course × durée). */
export const RISE_SIDE = Math.ceil((PHYS.runSpeed * (-PHYS.jumpVel / PHYS.gravity)) / TILE);
/**
 * Passage vers le haut entre deux salles : le jeu relance Lio à 8,2 px/frame
 * au moins (voir checkTransition), soit ce nombre de rangées depuis le bas de
 * la salle d'arrivée.
 */
export const UP_TRANSITION_VY = 8.2;
export const UP_TRANSITION_ROWS = Math.ceil((UP_TRANSITION_VY * UP_TRANSITION_VY) / (2 * PHYS.gravity) / TILE);
/**
 * Rebond sur un ennemi (coup vers le bas ou plongeon) : relance la montée à
 * 6,6 px/frame et rend ruée et double saut. Arrondi vers le haut.
 */
export const POGO_ROWS = Math.ceil((PHYS.pogoVel * PHYS.pogoVel) / (2 * PHYS.gravity) / TILE);
/** Portée de la ruée, en tuiles. */
export const DASH_TILES = Math.ceil((PHYS.dashSpeed * PHYS.dashFrames) / TILE);

const MAX_B = Math.max(JUMP_ROWS, AIR_JUMP_ROWS, WALL_JUMP_ROWS, UP_TRANSITION_ROWS, POGO_ROWS);
const MAX_R = RISE_SIDE;
const K_CAP = 12;

/**
 * Pas latéraux permis après k rangées de chute libre partie à vitesse
 * verticale nulle : x = v·√(2·16k/g), puis vitesse limite ; +1 de marge pour
 * la position dans la tuile.
 */
export function fallSide(k: number): number {
  const kk = Math.min(k, 4);
  const early = (PHYS.runSpeed * Math.sqrt((2 * TILE * kk) / PHYS.gravity)) / TILE;
  const late = Math.max(0, k - 4) * (PHYS.runSpeed / PHYS.maxFall);
  return Math.floor(early + late + 0.35) + 1;
}
const MAX_U = fallSide(K_CAP);
const FALL_SIDE = Array.from({ length: K_CAP + 1 }, (_, k) => fallSide(k));

/** Sous-états : montée (b rangées, r pas latéraux restants) ou chute (k rangées, u pas utilisés). */
const RISE_STATES = (MAX_B + 1) * (MAX_R + 1);
const STAND = -1;
/** Résumé par (cellule, ruée, double saut) : meilleur b par r, plus petit u par k. */
const SLOTS = MAX_R + 1 + K_CAP + 1;
const rise = (b: number, r: number): number => b * (MAX_R + 1) + r;
const fall = (k: number, u: number): number => RISE_STATES + k * (MAX_U + 1) + u;

export interface SearchResult {
  /** Cases où Lio s'est posée. */
  landed: number[];
  /** Vrai si la recherche s'est arrêtée sur une case visée. */
  hit: boolean;
}

export class Reach {
  private readonly w: number;
  private readonly roomOf: Int16Array;
  private readonly compact: Int32Array;
  private readonly fit: Uint8Array;
  private readonly sup: Uint8Array;
  private readonly wall: Uint8Array;
  private readonly breakBelow: Uint8Array;
  /** Cases où un rebond sur ennemi est possible (vide si le modèle l'ignore). */
  private readonly pogo: Uint8Array;
  private readonly best: Int8Array;
  private readonly bestStamp: Uint16Array;
  private readonly standStamp: Uint16Array;
  private stamp = 0;
  private readonly elan: boolean;
  private readonly envol: boolean;
  private readonly agrippe: boolean;

  constructor(grid: WorldGrid, kit: Kit) {
    const { pass, support } = tileRules(kit);
    const w = (this.w = grid.w);
    this.roomOf = grid.room;
    const n = grid.tiles.length;
    const t = (c: number): number => grid.tiles[c] ?? -1;
    const wallTile = (x: number): boolean => x === -1 || x === T.Solid || x === T.Crystal || x === T.Cracked || x === T.Breakable || (x === T.Gate && !pass(x));
    this.compact = new Int32Array(n).fill(-1);
    this.fit = new Uint8Array(n);
    this.sup = new Uint8Array(n);
    this.wall = new Uint8Array(n);
    this.breakBelow = new Uint8Array(n);
    this.pogo = kit.pogo ?? new Uint8Array(n);
    let m = 0;
    for (let c = w; c < n - w; c++) {
      if ((grid.room[c] ?? -1) < 0) continue;
      this.compact[c] = m++;
      this.fit[c] = pass(t(c)) && pass(t(c - w)) ? 1 : 0;
      this.sup[c] = support(t(c + w)) ? 1 : 0;
      const side = (d: number): boolean => wallTile(t(c + d)) || wallTile(t(c - w + d));
      this.wall[c] = side(-1) || side(1) ? 1 : 0;
      const below = t(c + w);
      this.breakBelow[c] = below === T.Breakable || (below === T.Crystal && !!kit.abilities.echo) || (below === T.Cracked && !!kit.abilities.plongeon) || below === T.OneWay ? 1 : 0;
    }
    this.best = new Int8Array(m * 4 * SLOTS);
    this.bestStamp = new Uint16Array(m * 4 * SLOTS);
    this.standStamp = new Uint16Array(n);
    this.elan = !!kit.abilities.elan;
    this.envol = !!kit.abilities.envol;
    this.agrippe = !!kit.abilities.agrippe;
  }

  canStand(c: number): boolean {
    return this.fit[c] === 1 && this.sup[c] === 1;
  }

  /** Toutes les positions debout du monde. */
  standCells(): number[] {
    const out: number[] = [];
    for (let c = 0; c < this.fit.length; c++) if (this.canStand(c)) out.push(c);
    return out;
  }

  private nextStamp(): number {
    if (++this.stamp >= 0xffff) {
      this.bestStamp.fill(0);
      this.standStamp.fill(0);
      this.stamp = 1;
    }
    return this.stamp;
  }

  /**
   * Recherche depuis la position debout `start`.
   * - `explore` : enchaîne aussi les atterrissages (atteignabilité complète) ;
   *   sinon on s'arrête aux cases d'atterrissage (un seul « bond »).
   * - `target` : arrêt immédiat dès qu'on se pose sur une case visée.
   * - `touch` : appelé pour chaque case traversée (ramassage d'objets).
   */
  search(start: number, opts: { explore?: boolean; target?: (c: number) => boolean; touch?: (c: number) => void } = {}): SearchResult {
    const stamp = this.nextStamp();
    const { w, fit, sup, best, bestStamp: bs, compact } = this;
    const landed: number[] = [];
    const stack: number[] = [];
    let hit = false;
    const dash0 = this.elan ? 1 : 0;
    const aj0 = this.envol ? 1 : 0;

    // Élagage par dominance : un état est inutile si un état déjà vu dans la même
    // case a au moins autant de ruée, de double saut et de marge de mouvement.
    const dominated = (base: number, sub: number): boolean => {
      if (sub < RISE_STATES) {
        const b = Math.floor(sub / (MAX_R + 1));
        for (let r = sub % (MAX_R + 1); r <= MAX_R; r++) if (bs[base + r] === stamp && (best[base + r] as number) >= b) return true;
        return false;
      }
      const f = sub - RISE_STATES;
      const u = f % (MAX_U + 1);
      for (let k = Math.floor(f / (MAX_U + 1)); k <= K_CAP; k++) {
        const j = base + MAX_R + 1 + k;
        if (bs[j] === stamp && (best[j] as number) <= u) return true;
      }
      return false;
    };
    const land = (c: number): void => {
      if (this.standStamp[c] === stamp) return;
      this.standStamp[c] = stamp;
      landed.push(c);
      if (opts.target?.(c)) hit = true;
      else if (opts.explore || c === start) stack.push(c, STAND, 0, 0);
    };
    const push = (c: number, sub: number, dash: number, aj: number): void => {
      const ci = compact[c] ?? -1;
      if (ci < 0) return;
      for (let d = dash; d <= 1; d++) for (let a = aj; a <= 1; a++) if (dominated((ci * 4 + d * 2 + a) * SLOTS, sub)) return;
      const base = (ci * 4 + dash * 2 + aj) * SLOTS;
      if (sub < RISE_STATES) {
        const j = base + (sub % (MAX_R + 1));
        const b = Math.floor(sub / (MAX_R + 1));
        if (bs[j] !== stamp || (best[j] as number) < b) best[j] = b;
        bs[j] = stamp;
      } else {
        const f = sub - RISE_STATES;
        const j = base + MAX_R + 1 + Math.floor(f / (MAX_U + 1));
        const u = f % (MAX_U + 1);
        if (bs[j] !== stamp || (best[j] as number) > u) best[j] = u;
        bs[j] = stamp;
      }
      stack.push(c, sub, dash, aj);
    };
    const dashFrom = (c: number, aj: number): void => {
      for (const d of [-1, 1]) {
        let n = c;
        for (let i = 0; i < DASH_TILES; i++) {
          n += d;
          if (!fit[n]) break;
          push(n, fall(0, 0), 0, aj);
        }
      }
    };

    this.standStamp[start] = stamp;
    stack.push(start, STAND, 0, 0);
    while (stack.length > 0 && !hit) {
      const aj = stack.pop() as number;
      const dash = stack.pop() as number;
      const sub = stack.pop() as number;
      const c = stack.pop() as number;
      opts.touch?.(c);
      if (sub === STAND) {
        // Au sol : marcher, sauter, se laisser tomber, ruer.
        for (const d of [-1, 1]) {
          const n = c + d;
          if (!fit[n]) continue;
          if (sup[n]) land(n);
          else push(n, fall(0, 0), dash0, aj0);
        }
        push(c, rise(JUMP_ROWS, MAX_R), dash0, aj0);
        if (this.breakBelow[c] && fit[c + w]) push(c + w, fall(0, 0), dash0, aj0);
        if (this.elan) dashFrom(c, aj0);
        continue;
      }
      if (sub < RISE_STATES) {
        const b = Math.floor(sub / (MAX_R + 1));
        const r = sub % (MAX_R + 1);
        if (b > 0 && fit[c - w]) {
          // Passage vers le haut : la transition relance la montée.
          const up = this.roomOf[c - w] !== this.roomOf[c] || this.roomOf[c - 2 * w] !== this.roomOf[c];
          push(c - w, up ? rise(Math.max(b - 1, UP_TRANSITION_ROWS), MAX_R) : rise(b - 1, r), dash, aj);
        }
        if (r > 0) {
          if (fit[c - 1]) push(c - 1, rise(b, r - 1), dash, aj);
          if (fit[c + 1]) push(c + 1, rise(b, r - 1), dash, aj);
        }
        push(c, fall(0, 0), dash, aj);
      } else {
        const f = sub - RISE_STATES;
        const k = Math.floor(f / (MAX_U + 1));
        const u = f % (MAX_U + 1);
        if (sup[c]) {
          land(c);
          continue;
        }
        if (fit[c + w]) push(c + w, fall(Math.min(K_CAP, k + 1), u), dash, aj);
        if (u < (FALL_SIDE[k] as number)) {
          if (fit[c - 1]) push(c - 1, fall(k, u + 1), dash, aj);
          if (fit[c + 1]) push(c + 1, fall(k, u + 1), dash, aj);
        }
      }
      if (dash) dashFrom(c, aj);
      if (this.pogo[c]) push(c, rise(POGO_ROWS, MAX_R), dash0, aj0);
      if (aj) push(c, rise(AIR_JUMP_ROWS, MAX_R), dash, 0);
      if (this.agrippe && this.wall[c]) push(c, rise(WALL_JUMP_ROWS, MAX_R), dash0, aj);
    }
    return { landed, hit };
  }
}
