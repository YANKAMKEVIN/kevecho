import { emptyInput, INPUT_KEYS, type InputFrame } from '../core/input';
import type { AbilityId } from '../core/types';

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

  attach(target: Window): void {
    target.addEventListener('keydown', (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') this.menuQueue.push('pause');
      else if (e.code === 'KeyM' || e.code === 'Tab') this.menuQueue.push('map');
      this.keys.add(e.code);
      this.keyTaps.add(e.code);
      if (KEYMAP[e.code] || e.code === 'Tab') e.preventDefault();
      this.onAnyInput();
    });
    target.addEventListener('keyup', (e) => this.keys.delete(e.code));
    target.addEventListener('blur', () => {
      this.keys.clear();
      this.keyTaps.clear();
      this.touch = emptyInput();
    });
  }

  takeMenu(): MenuInput {
    const out = { pause: false, map: false };
    for (const m of this.menuQueue) out[m] = true;
    this.menuQueue = [];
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
    for (const set of [this.keys, this.keyTaps]) {
      for (const k of set) {
        const a = KEYMAP[k];
        if (a) out[a] = true;
      }
    }
    this.keyTaps.clear();
    for (const k of INPUT_KEYS) this.touchTaps[k] = false;
    this.readGamepad(out);
    return out;
  }

  private padPrev: boolean[] = [];
  private readGamepad(out: InputFrame): void {
    const pads = typeof navigator !== 'undefined' && navigator.getGamepads ? navigator.getGamepads() : [];
    for (const pad of pads) {
      if (!pad) continue;
      const b = (i: number): boolean => !!pad.buttons[i]?.pressed;
      const ax = pad.axes[0] ?? 0;
      const ay = pad.axes[1] ?? 0;
      if (ax < -0.4 || b(14)) out.left = true;
      if (ax > 0.4 || b(15)) out.right = true;
      if (ay < -0.5 || b(12)) out.up = true;
      if (ay > 0.5 || b(13)) out.down = true;
      if (b(0)) out.jump = true;
      if (b(2)) out.attack = true;
      if (b(1) || b(5) || b(7)) out.dash = true;
      if (b(3)) out.echo = true;
      if (b(4) || b(6)) out.heal = true;
      if (b(9) && !this.padPrev[9]) this.menuQueue.push('pause');
      if (b(8) && !this.padPrev[8]) this.menuQueue.push('map');
      this.padPrev = pad.buttons.map((x) => x.pressed);
      if (pad.buttons.some((x) => x.pressed)) this.onAnyInput();
      break;
    }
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
    root.querySelectorAll<HTMLButtonElement>('[data-menu]').forEach((btn) => {
      btn.addEventListener('pointerdown', (e) => {
        e.preventDefault();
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
