import { emptyInput, INPUT_KEYS, type InputFrame } from '../core/input';
import type { AbilityId } from '../core/types';
import { PadReader, type PadEdges } from './gamepad';

/** Actions de menu (hors gameplay). */
export interface MenuInput { pause: boolean; map: boolean }

const KEYMAP: Record<string, keyof InputFrame> = {
  ArrowLeft: 'left', KeyA: 'left', KeyQ: 'left',
  ArrowRight: 'right', KeyD: 'right',
  ArrowUp: 'up', KeyW: 'up', KeyZ: 'up',
  ArrowDown: 'down', KeyS: 'down',
  Space: 'jump', KeyK: 'jump',
  KeyJ: 'attack', KeyX: 'attack',
  KeyL: 'dash', ShiftLeft: 'dash', ShiftRight: 'dash', KeyC: 'dash',
  KeyE: 'echo', KeyI: 'echo',
  KeyR: 'heal', KeyH: 'heal',
};

/**
 * Regroupe clavier, manette et commandes tactiles en un seul état d'entrée.
 */
export class Controls {
  private keys = new Set<string>();
  private touch = emptyInput();
  /** Appuis tactiles survenus depuis la dernière lecture (une tape plus courte qu'une image compte quand même). */
  private touchTaps = emptyInput();
  /** Touches enfoncées depuis la dernière lecture, même relâchées entre deux images. */
  private keyTaps = new Set<string>();
  /** Tampon réutilisé à chaque lecture (aucune allocation par image). */
  private out = emptyInput();
  private menuQueue: (keyof MenuInput)[] = [];
  touchVisible = false;
  private root: HTMLElement | null = null;
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private knob: HTMLElement | null = null;
  onAnyInput: () => void = () => {};
  vibrate = true;

  /** Un menu DOM a la main : le clavier va à `menuKey` et ne touche plus au jeu. */
  menuOpen = false;
  menuKey: (e: KeyboardEvent) => void = () => {};
  /**
   * État réel des menus, relu à chaque touche : un menu ouvert ou fermé par un clic
   * (Jouer, Reprendre) n'est vu par la boucle qu'à l'image suivante, et une touche
   * frappée entre-temps partait au mauvais destinataire (Échap juste après Jouer perdue).
   */
  menuActive: () => boolean = () => this.menuOpen;
  private pad = new PadReader();
  private menuOut: MenuInput = { pause: false, map: false };

  attach(target: Window): void {
    target.addEventListener('keydown', (e) => {
      this.onAnyInput();
      this.setMenuOpen(this.menuActive());
      if (this.menuOpen) {
        this.menuKey(e);
        return;
      }
      if (KEYMAP[e.code] || e.code === 'Tab') e.preventDefault();
      // Répétition d'une touche enfoncée dans un menu : elle n'existe pas pour le jeu.
      if (e.repeat && !this.keys.has(e.code)) return;
      if (e.code === 'Escape' || e.code === 'KeyP') this.menuQueue.push('pause');
      else if (e.code === 'KeyM' || e.code === 'Tab') this.menuQueue.push('map');
      this.keys.add(e.code);
      this.keyTaps.add(e.code);
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => {
      this.keys.clear();
      this.keyTaps.clear();
      this.touch = emptyInput();
    });
  }

  /**
   * Ouverture ou fermeture d'un menu. À la fermeture, ce qui est encore
   * enfoncé sur la manette est ignoré jusqu'au relâchement, et les appuis
   * clavier antérieurs au menu sont oubliés.
   */
  setMenuOpen(open: boolean): void {
    if (open === this.menuOpen) return;
    this.menuOpen = open;
    this.keyTaps.clear();
    if (open) this.keys.clear();
    else this.pad.absorb();
  }

  /** Fronts montants de la manette pour les menus (une fois par image). */
  pollPad(): PadEdges {
    return this.pad.poll();
  }

  /** Demandes de pause et de carte depuis la dernière image (objet réutilisé). */
  takeMenu(): MenuInput {
    const out = this.menuOut;
    out.pause = out.map = false;
    for (const m of this.menuQueue) out[m] = true;
    this.menuQueue.length = 0;
    return out;
  }

  pushMenu(m: keyof MenuInput): void {
    this.menuQueue.push(m);
  }

  /**
   * État des commandes pour l'image à simuler. Le résultat est un tampon
   * réutilisé : il faut le copier pour le conserver.
   */
  read(): InputFrame {
    const out = this.out;
    for (const k of INPUT_KEYS) out[k] = this.touch[k] || this.touchTaps[k];
    for (const k of this.keys) {
      const a = KEYMAP[k];
      if (a) out[a] = true;
    }
    for (const k of this.keyTaps) {
      const a = KEYMAP[k];
      if (a) out[a] = true;
    }
    this.keyTaps.clear();
    for (const k of INPUT_KEYS) this.touchTaps[k] = false;
    if (this.pad.applyTo(out)) this.onAnyInput();
    // Boutique ouverte : la manette sert au menu, pas au jeu (A achète, il ne doit pas aussi faire partir).
    if (this.menuOpen) for (const k of INPUT_KEYS) out[k] = false;
    return out;
  }

  buzz(ms: number): void {
    if (!this.vibrate) return;
    try {
      navigator.vibrate?.(ms);
    } catch {
      /* non pris en charge */
    }
  }

  /** Construit la surcouche tactile (joystick + boutons). */
  buildTouch(root: HTMLElement): void {
    this.root = root;
    root.innerHTML = `
      <div class="stick-zone" data-zone="stick"><div class="stick-base"><div class="stick-knob"></div></div></div>
      <div class="pad">
        <button class="tb tb-heal" data-act="heal" aria-label="Soin"><span>Soin</span></button>
        <button class="tb tb-echo" data-act="echo" aria-label="Écho"><span>Écho</span></button>
        <button class="tb tb-dash" data-act="dash" aria-label="Ruée"><span>Ruée</span></button>
        <button class="tb tb-attack" data-act="attack" aria-label="Frappe"><span>Frappe</span></button>
        <button class="tb tb-jump" data-act="jump" aria-label="Saut"><span>Saut</span></button>
      </div>
      <div class="topbtns">
        <button class="tb-small" data-menu="map" aria-label="Carte">Carte</button>
        <button class="tb-small" data-menu="pause" aria-label="Pause">❚❚</button>
      </div>`;
    this.knob = root.querySelector('.stick-knob');
    const zone = root.querySelector('[data-zone="stick"]') as HTMLElement;
    zone.addEventListener('pointerdown', (e) => {
      this.stickId = e.pointerId;
      zone.setPointerCapture(e.pointerId);
      const r = zone.getBoundingClientRect();
      this.stickOrigin = { x: Math.min(Math.max(e.clientX, r.left + 60), r.right - 60), y: Math.min(Math.max(e.clientY, r.top + 60), r.bottom - 60) };
      const base = zone.querySelector('.stick-base') as HTMLElement;
      base.style.left = `${this.stickOrigin.x - r.left}px`;
      base.style.top = `${this.stickOrigin.y - r.top}px`;
      base.classList.add('active');
      this.moveStick(e.clientX, e.clientY);
      this.onAnyInput();
    });
    zone.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stickId) this.moveStick(e.clientX, e.clientY);
    });
    const end = (e: PointerEvent): void => {
      if (e.pointerId !== this.stickId) return;
      this.stickId = null;
      this.touch.left = this.touch.right = this.touch.up = this.touch.down = false;
      if (this.knob) this.knob.style.transform = 'translate(-50%, -50%)';
      zone.querySelector('.stick-base')?.classList.remove('active');
    };
    zone.addEventListener('pointerup', end);
    zone.addEventListener('pointercancel', end);
    root.querySelectorAll<HTMLButtonElement>('[data-act]').forEach((btn) => {
      const act = btn.dataset.act as keyof InputFrame;
      const down = (e: PointerEvent): void => {
        e.preventDefault();
        btn.setPointerCapture(e.pointerId);
        this.touch[act] = true;
        this.touchTaps[act] = true;
        btn.classList.add('on');
        this.buzz(8);
        this.onAnyInput();
      };
      const up = (): void => {
        this.touch[act] = false;
        btn.classList.remove('on');
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointercancel', up);
      btn.addEventListener('lostpointercapture', up);
      btn.addEventListener('contextmenu', (e) => e.preventDefault());
    });
    // Au « click » (doigt levé) et non au pointerdown : ouvert dès le doigt posé, le menu recevait
    // ensuite le click de ce même toucher, et « Carte » tombait sur « Fermer », juste dessous.
    root.querySelectorAll<HTMLButtonElement>('[data-menu]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => e.preventDefault());
      btn.addEventListener('click', () => {
        this.menuQueue.push(btn.dataset.menu as keyof MenuInput);
      });
    });
  }

  private moveStick(x: number, y: number): void {
    const dx = x - this.stickOrigin.x;
    const dy = y - this.stickOrigin.y;
    const d = Math.hypot(dx, dy);
    const max = 46;
    const k = d > max ? max / d : 1;
    if (this.knob) this.knob.style.transform = `translate(calc(-50% + ${dx * k}px), calc(-50% + ${dy * k}px))`;
    const dead = 14;
    this.touch.left = dx < -dead;
    this.touch.right = dx > dead;
    this.touch.up = dy < -dead * 2.2;
    this.touch.down = dy > dead * 2.2;
  }

  /** N'affiche que les boutons des capacités acquises. */
  syncAbilities(abilities: Partial<Record<AbilityId, true>>): void {
    if (!this.root) return;
    const show = (sel: string, on: boolean): void => {
      const el = this.root?.querySelector<HTMLElement>(sel);
      if (el) el.style.display = on ? '' : 'none';
    };
    show('.tb-dash', !!abilities.elan || !!abilities.plongeon);
    show('.tb-echo', !!abilities.echo);
  }

  setTouchVisible(v: boolean): void {
    this.touchVisible = v;
    if (this.root) this.root.style.display = v ? '' : 'none';
    if (!v) this.touch = emptyInput();
  }
}

export function isTouchDevice(): boolean {
  return typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);
}
