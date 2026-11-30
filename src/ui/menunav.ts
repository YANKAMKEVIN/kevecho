import type { PadEdges } from './gamepad';

/** Ce que la navigation demande à l'interface. */
export interface MenuHost {
  /** Conteneur du menu actif (écran ou boutique), ou null. */
  menuRoot(): HTMLElement | null;
  /** Nom du menu actif ('pause', 'map', 'shop'…). */
  menuName(): string;
  /** Retour : écran précédent, reprise de la partie, sortie de la boutique. */
  back(): void;
}

const FOCUSABLE = 'button:not([disabled]), input, [role="button"]';
/** Touches de jeu qui quittaient déjà la boutique (Ruée, Saut sauf Espace qui valide). */
const SHOP_LEAVE = new Set(['ShiftLeft', 'ShiftRight', 'KeyL', 'KeyC', 'KeyK']);

function visible(el: HTMLElement): boolean {
  return el.getClientRects().length > 0;
}

/**
 * Navigation des menus au clavier et à la manette : flèches, croix ou stick
 * pour passer d'un élément à l'autre (Tab reste piégé dans le menu), Entrée,
 * Espace ou A pour valider, Échap, Retour arrière ou B pour revenir.
 * Gauche/droite règlent les curseurs et les choix à valeurs.
 */
export class MenuNav {
  constructor(private host: MenuHost) {}

  private items(root: HTMLElement): HTMLElement[] {
    return Array.from(root.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(visible);
  }

  private active(root: HTMLElement): HTMLElement | null {
    const a = document.activeElement;
    return a instanceof HTMLElement && root.contains(a) && a !== root ? a : null;
  }

  /** Déplace le focus (boucle aux extrémités). */
  move(delta: 1 | -1): void {
    const root = this.host.menuRoot();
    if (!root) return;
    const list = this.items(root);
    if (list.length === 0) return;
    const cur = this.active(root);
    const i = cur ? list.indexOf(cur) : -1;
    const next = i < 0 ? (delta > 0 ? 0 : list.length - 1) : (i + delta + list.length) % list.length;
    list[next]?.focus({ preventScroll: false });
  }

  /** Valide l'élément ciblé (le premier si aucun). */
  activate(): void {
    const root = this.host.menuRoot();
    if (!root) return;
    const el = this.active(root);
    if (!el) {
      this.move(1);
      return;
    }
    if (el instanceof HTMLInputElement && el.type === 'range') return;
    el.click();
  }

  /** Gauche/droite : curseur ou choix à valeurs. Renvoie vrai si l'élément a réagi. */
  adjust(dir: 1 | -1, viaKeyboard: boolean): boolean {
    const root = this.host.menuRoot();
    const el = root && this.active(root);
    if (!el) return false;
    if (el instanceof HTMLInputElement && el.type === 'range') {
      if (viaKeyboard) return false; // le navigateur s'en charge
      if (dir > 0) el.stepUp();
      else el.stepDown();
      el.dispatchEvent(new Event('input', { bubbles: true }));
      return true;
    }
    if (el.dataset.cycle) {
      el.dispatchEvent(new CustomEvent('cycle', { detail: dir }));
      return true;
    }
    return false;
  }

  key(e: KeyboardEvent): void {
    const root = this.host.menuRoot();
    const name = this.host.menuName();
    if (!root) return;
    const el = this.active(root);
    switch (e.code) {
      case 'ArrowDown':
      case 'ArrowUp':
        e.preventDefault();
        this.move(e.code === 'ArrowDown' ? 1 : -1);
        return;
      case 'Tab':
        e.preventDefault();
        if (name === 'map') this.host.back();
        else this.move(e.shiftKey ? -1 : 1);
        return;
      case 'ArrowLeft':
      case 'ArrowRight':
        if (this.adjust(e.code === 'ArrowRight' ? 1 : -1, true)) e.preventDefault();
        return;
      case 'Escape':
      case 'Backspace':
        e.preventDefault();
        this.host.back();
        return;
      case 'KeyP':
        if (name === 'pause') this.host.back();
        return;
      case 'KeyM':
        if (name === 'map') this.host.back();
        return;
      case 'Enter':
      case 'NumpadEnter':
      case 'Space':
        if (e.repeat) {
          e.preventDefault();
          return;
        }
        // Les boutons se valident seuls ; il reste les lignes « bouton », les cases à cocher
        // (Entrée) et l'absence de focus (après un clic à côté, par exemple).
        if (!el) {
          e.preventDefault();
          this.move(1);
        } else if (el.getAttribute('role') === 'button' || (e.code !== 'Space' && el instanceof HTMLInputElement && el.type === 'checkbox')) {
          e.preventDefault();
          el.click();
        }
        return;
      default:
        if (name === 'shop' && SHOP_LEAVE.has(e.code)) {
          e.preventDefault();
          this.host.back();
        }
    }
  }

  pad(ed: PadEdges): void {
    const name = this.host.menuName();
    if (ed.up) this.move(-1);
    if (ed.down) this.move(1);
    if (ed.left) this.adjust(-1, false);
    if (ed.right) this.adjust(1, false);
    if (ed.a) this.activate();
    else if (ed.b) this.host.back();
    else if (ed.start && (name === 'pause' || name === 'map')) this.host.back();
    else if (ed.select && name === 'map') this.host.back();
  }
}
