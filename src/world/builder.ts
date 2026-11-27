import { CELL_H, CELL_W } from '../core/constants';
import type { ZoneId } from '../core/types';
import type { RoomDef } from './types';

/**
 * Petit outil d'édition de niveaux : on dessine chaque salle avec des primitives
 * (rectangles, plateformes, ouvertures) en coordonnées de tuiles, ce qui évite
 * les erreurs de comptage de caractères.
 */
export class Grid {
  readonly w: number;
  readonly h: number;
  private cells: string[][];

  constructor(cw: number, ch: number) {
    this.w = cw * CELL_W;
    this.h = ch * CELL_H;
    this.cells = Array.from({ length: this.h }, () => Array.from({ length: this.w }, () => '.'));
  }

  set(x: number, y: number, c: string): this {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) throw new Error(`Hors grille : ${x},${y}`);
    (this.cells[y] as string[])[x] = c;
    return this;
  }

  /** Remplit le rectangle inclusif [x0..x1]×[y0..y1]. */
  rect(x0: number, y0: number, x1: number, y1: number, c = '#'): this {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) this.set(x, y, c);
    return this;
  }

  /** Bordure pleine sur les quatre côtés. */
  border(): this {
    this.rect(0, 0, this.w - 1, 0).rect(0, this.h - 1, this.w - 1, this.h - 1);
    this.rect(0, 0, 0, this.h - 1).rect(this.w - 1, 0, this.w - 1, this.h - 1);
    return this;
  }

  /** Sol plein à partir de la ligne y jusqu'en bas. */
  floor(y: number, x0 = 0, x1 = this.w - 1): this {
    return this.rect(x0, y, x1, this.h - 1);
  }

  /** Plateforme traversable. */
  plat(x0: number, x1: number, y: number): this {
    return this.rect(x0, y, x1, y, '=');
  }

  /** Ouverture sur un bord : L/R (lignes y0..y1) ou T/B (colonnes x0..x1). */
  open(side: 'L' | 'R' | 'T' | 'B', a: number, b: number): this {
    if (side === 'L') this.rect(0, a, 0, b, '.');
    if (side === 'R') this.rect(this.w - 1, a, this.w - 1, b, '.');
    if (side === 'T') this.rect(a, 0, b, 0, '.');
    if (side === 'B') this.rect(a, this.h - 1, b, this.h - 1, '.');
    return this;
  }

  rows(): string[] {
    return this.cells.map((r) => r.join(''));
  }
}

export interface RoomSpec extends Omit<RoomDef, 'map'> {
  draw: (g: Grid) => void;
}

export function buildRoom(spec: RoomSpec): RoomDef {
  const grid = new Grid(spec.cw, spec.ch);
  spec.draw(grid);
  const { draw: _draw, ...rest } = spec;
  return { ...rest, map: grid.rows() };
}

export function zoneRooms(zone: ZoneId, specs: Omit<RoomSpec, 'zone'>[]): RoomDef[] {
  return specs.map((s) => buildRoom({ ...s, zone }));
}
