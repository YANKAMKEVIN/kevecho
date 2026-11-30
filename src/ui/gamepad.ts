import type { InputFrame } from '../core/input';

/** Fronts montants de la manette utiles aux menus (une lecture par image). */
export interface PadEdges {
  up: boolean;
  down: boolean;
  left: boolean;
  right: boolean;
  a: boolean;
  b: boolean;
  start: boolean;
  select: boolean;
}

const BUTTONS = 17;
const DIRS = ['up', 'down', 'left', 'right'] as const;

/**
 * Lecture de la première manette branchée, sans allocation par image.
 * Les boutons encore enfoncés à la fermeture d'un menu sont « absorbés » :
 * ils ne comptent pour le jeu qu'une fois relâchés (le A qui valide
 * « Reprendre » ne doit pas faire sauter Lio).
 */
export class PadReader {
  private prev: boolean[] = new Array<boolean>(BUTTONS).fill(false);
  private absorbed: boolean[] = new Array<boolean>(BUTTONS).fill(false);
  private dirPrev = { up: false, down: false, left: false, right: false };
  private dirNow = { up: false, down: false, left: false, right: false };
  readonly edges: PadEdges = { up: false, down: false, left: false, right: false, a: false, b: false, start: false, select: false };

  private first(): Gamepad | null {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : null;
    if (!pads) return null;
    for (let i = 0; i < pads.length; i++) {
      const p = pads[i];
      if (p) return p;
    }
    return null;
  }

  private static down(pad: Gamepad, i: number): boolean {
    return !!pad.buttons[i]?.pressed;
  }

  /** Bouton enfoncé et non absorbé ; un bouton relâché cesse d'être absorbé. */
  private live(pad: Gamepad, i: number): boolean {
    const d = PadReader.down(pad, i);
    if (!d) this.absorbed[i] = false;
    return d && !this.absorbed[i];
  }

  /** Ajoute la manette à l'état de jeu. Renvoie vrai si un bouton est enfoncé. */
  applyTo(out: InputFrame): boolean {
    const pad = this.first();
    if (!pad) return false;
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    if (ax < -0.4 || this.live(pad, 14)) out.left = true;
    if (ax > 0.4 || this.live(pad, 15)) out.right = true;
    if (ay < -0.5 || this.live(pad, 12)) out.up = true;
    if (ay > 0.5 || this.live(pad, 13)) out.down = true;
    if (this.live(pad, 0)) out.jump = true;
    if (this.live(pad, 2)) out.attack = true;
    if (this.live(pad, 1) || this.live(pad, 5) || this.live(pad, 7)) out.dash = true;
    if (this.live(pad, 3)) out.echo = true;
    if (this.live(pad, 4) || this.live(pad, 6)) out.heal = true;
    for (let i = 0; i < pad.buttons.length; i++) if (pad.buttons[i]?.pressed) return true;
    return false;
  }

  /** Fronts montants depuis la lecture précédente (menus, pause, carte). */
  poll(): PadEdges {
    const e = this.edges;
    const pad = this.first();
    const now = this.dirNow;
    if (!pad) {
      e.up = e.down = e.left = e.right = e.a = e.b = e.start = e.select = false;
      this.prev.fill(false);
      now.up = now.down = now.left = now.right = false;
      for (const d of DIRS) this.dirPrev[d] = false;
      return e;
    }
    e.a = this.edge(pad, 0);
    e.b = this.edge(pad, 1);
    e.select = this.edge(pad, 8);
    e.start = this.edge(pad, 9);
    const ax = pad.axes[0] ?? 0;
    const ay = pad.axes[1] ?? 0;
    now.up = ay < -0.5 || PadReader.down(pad, 12);
    now.down = ay > 0.5 || PadReader.down(pad, 13);
    now.left = ax < -0.5 || PadReader.down(pad, 14);
    now.right = ax > 0.5 || PadReader.down(pad, 15);
    for (const d of DIRS) {
      e[d] = now[d] && !this.dirPrev[d];
      this.dirPrev[d] = now[d];
    }
    return e;
  }

  private edge(pad: Gamepad, i: number): boolean {
    const d = PadReader.down(pad, i);
    const r = d && !this.prev[i];
    this.prev[i] = d;
    return r;
  }

  /** Les boutons enfoncés maintenant seront ignorés par le jeu jusqu'à leur relâchement. */
  absorb(): void {
    const pad = this.first();
    if (!pad) return;
    for (let i = 0; i < BUTTONS; i++) this.absorbed[i] = PadReader.down(pad, i);
  }
}
