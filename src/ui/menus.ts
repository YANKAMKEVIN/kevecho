import type { GameState, Progress } from '../core/types';
import { hasImg } from '../render/assets';
import { completion, SLOT_COUNT } from '../save/save';
import { ABILITIES, ABILITY_ORDER, SHOP } from '../sim/content';
import { bg, esc, formatTime, imageUrl } from './dom';
import type { MenuHost } from './menunav';
import type { Settings } from './settings';

export interface SlotInfo { exists: boolean; progress?: Progress; savedAt?: number }

/** Actions que l'interface demande à l'application. */
export interface UiActions {
  startSlot(slot: number, fresh: boolean): void;
  deleteSlot(slot: number): void;
  slots(): SlotInfo[];
  settingsChanged(s: Settings): void;
  resume(): void;
  quitToTitle(): void;
  openMap(): void;
  buy(id: string): void;
  closeShop(): void;
  advanceDialog(): void;
  dismissBanner(): void;
  click(): void;
  fullscreen(): void;
}

/**
 * Écrans HTML superposés au canevas : titre, emplacements, options, pause,
 * carte, dialogues, bannières, boutique, mort et fin.
 */
export class Ui implements MenuHost {
  private screen: HTMLElement | null = null;
  /** Action « retour » de l'écran affiché (Échap, Retour arrière, B). */
  private backFn: (() => void) | null = null;
  private saveAlert: HTMLElement | null = null;
  private overlay: HTMLElement | null = null;
  private overlayKey = '';
  current: 'none' | 'loading' | 'title' | 'slots' | 'options' | 'pause' | 'map' | 'ending' = 'none';
  /** Canevas de la carte, redessiné par l'application. */
  mapCanvas: HTMLCanvasElement | null = null;

  constructor(private root: HTMLElement, private actions: UiActions, private settings: Settings) {}

  private mount(html: string, cls: string): HTMLElement {
    this.clearScreen();
    const el = document.createElement('div');
    el.className = `screen ${cls}`;
    el.innerHTML = html;
    this.root.appendChild(el);
    this.screen = el;
    el.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => {
      b.addEventListener('click', (e) => {
        e.stopPropagation();
        this.actions.click();
      });
    });
    return el;
  }

  clearScreen(): void {
    this.screen?.remove();
    this.screen = null;
    this.mapCanvas = null;
    this.backFn = null;
    this.current = 'none';
  }

  /** Vrai quand un menu a la main (écran, ou boutique par-dessus la partie). */
  menuActive(): boolean {
    return this.current !== 'none' || this.overlayKey.startsWith('s:');
  }

  menuRoot(): HTMLElement | null {
    if (this.screen) return this.screen;
    return this.overlayKey.startsWith('s:') ? this.overlay : null;
  }

  menuName(): string {
    return this.current === 'none' && this.overlayKey.startsWith('s:') ? 'shop' : this.current;
  }

  back(): void {
    if (this.current === 'none') {
      if (this.overlayKey.startsWith('s:')) {
        this.actions.click();
        this.actions.closeShop();
      }
      return;
    }
    if (!this.backFn) return;
    this.actions.click();
    this.backFn();
  }

  /** Bandeau persistant tant que la sauvegarde échoue (stockage plein ou bloqué). */
  saveWarning(failed: boolean): void {
    if (!failed) {
      this.saveAlert?.remove();
      this.saveAlert = null;
      return;
    }
    if (this.saveAlert) return;
    const el = document.createElement('div');
    el.className = 'save-alert';
    el.setAttribute('role', 'alert');
    el.textContent = 'Sauvegarde impossible : le stockage du navigateur est plein ou bloqué. Ta progression sera perdue à la fermeture de la page.';
    this.root.appendChild(el);
    this.saveAlert = el;
  }

  private on(sel: string, fn: (el: HTMLElement) => void): void {
    this.screen?.querySelectorAll<HTMLElement>(sel).forEach((el) => el.addEventListener('click', () => fn(el)));
  }

  private focusFirst(): void {
    // Premier élément dans l'ordre du document (une ligne d'emplacement avant son bouton « Effacer »).
    this.screen?.querySelector<HTMLElement>('.slot, button:not([disabled]), input')?.focus({ preventScroll: true });
  }

  loading(done: number, total: number): void {
    if (this.current !== 'loading') {
      this.mount('<div class="logo-text" style="font-size:40px">Résonance</div><div class="bar"><i></i></div>', 'loading');
      this.current = 'loading';
    }
    const bar = this.screen?.querySelector<HTMLElement>('.bar i');
    if (bar) bar.style.width = `${Math.round((done / Math.max(1, total)) * 100)}%`;
  }

  title(version: string): void {
    const slots = this.actions.slots();
    const last = this.settings.lastSlot;
    const canContinue = !!slots[last]?.exists;
    const logo = hasImg('logo') ? `<img class="logo" src="${imageUrl('logo')}" alt="Résonance" />` : '<h1 class="logo-text">Résonance</h1>';
    this.mount(
      `<div class="title-inner">${logo}
        <p class="subtitle">Rallume les cloches de la cité engloutie</p>
        <div class="menu">
          ${canContinue ? '<button class="btn" data-a id="b-continue">Continuer</button>' : ''}
          <button class="btn${canContinue ? ' ghost' : ''}" data-a id="b-play">${canContinue ? 'Emplacements' : 'Nouvelle partie'}</button>
          <button class="btn ghost" data-a id="b-options">Options</button>
        </div>
      </div>
      <div class="hint">Clavier, manette ou tactile</div>
      <div class="version">v${esc(version)}</div>`,
      'title-screen',
    );
    if (this.screen) this.screen.style.cssText = bg('titre');
    this.current = 'title';
    this.on('#b-continue', () => this.actions.startSlot(last, false));
    this.on('#b-play', () => (canContinue ? this.slots(version) : this.actions.startSlot(this.firstFreeSlot(slots), true)));
    this.on('#b-options', () => this.options(() => this.title(version)));
    this.focusFirst();
  }

  private firstFreeSlot(slots: SlotInfo[]): number {
    const i = slots.findIndex((s) => !s.exists);
    return i < 0 ? 0 : i;
  }

  slots(version: string): void {
    const slots = this.actions.slots();
    const rows = Array.from({ length: SLOT_COUNT }, (_, i) => {
      const s = slots[i];
      if (!s?.exists || !s.progress) {
        return `<button class="slot" data-a data-slot="${i}"><span class="num">${i + 1}</span><span class="info"><b>Emplacement libre</b>Commencer une nouvelle aventure</span></button>`;
      }
      const p = s.progress;
      const relics = ABILITY_ORDER.filter((a) => p.abilities[a]).length;
      const date = s.savedAt ? new Date(s.savedAt).toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' }) : '';
      return `<div class="slot" role="button" tabindex="0" data-a data-slot="${i}"><span class="num">${i + 1}</span>
        <span class="info"><b>${relics} relique${relics > 1 ? 's' : ''} · ${Object.keys(p.bosses).length}/5 cloches</b>${formatTime(p.playFrames)} · ${esc(date)}</span>
        <span class="pct">${completion(p)}%</span>
        <button class="del" data-a data-del="${i}" aria-label="Effacer l'emplacement ${i + 1}">Effacer</button></div>`;
    }).join('');
    this.mount(`<div class="panel"><h2>Emplacements</h2><div class="slots">${rows}</div>
      <div class="menu" style="margin:16px auto 0"><button class="btn ghost" data-a id="b-back">Retour</button></div></div>`, 'dim');
    this.current = 'slots';
    this.on('[data-slot]', (el) => {
      const i = Number(el.dataset.slot);
      this.actions.startSlot(i, !slots[i]?.exists);
    });
    this.screen?.querySelectorAll<HTMLElement>('[data-del]').forEach((el) => {
      let armed = false;
      el.addEventListener('click', (e) => {
        e.stopPropagation();
        if (!armed) {
          armed = true;
          el.textContent = 'Sûr ?';
          return;
        }
        this.actions.deleteSlot(Number(el.dataset.del));
        this.slots(version);
      });
    });
    this.on('#b-back', () => this.title(version));
    this.backFn = () => this.title(version);
    this.focusFirst();
  }

  options(back: () => void): void {
    const s = this.settings;
    const choices: Record<string, [string, string][]> = {
      touch: [['auto', 'Auto'], ['on', 'Toujours'], ['off', 'Jamais']],
      quality: [['auto', 'Auto'], ['high', 'Haute'], ['low', 'Économie']],
    };
    const labels: Record<string, string> = { touch: 'Contrôles tactiles', quality: 'Qualité graphique' };
    const label = (name: string, value: string): string => choices[name]?.find(([v]) => v === value)?.[1] ?? value;
    // Choix à valeurs : un bouton qui fait défiler les options (clic, Entrée, A, ou gauche/droite).
    const sel = (name: string, value: string): string =>
      `<button class="btn ghost cycle" data-a data-cycle="${name}" aria-label="${labels[name]} : ${label(name, value)}">‹ ${label(name, value)} ›</button>`;
    this.mount(
      `<div class="panel"><h2>Options</h2>
        <label class="row">Musique <input type="range" min="0" max="1" step="0.05" value="${s.music}" data-set="music" /></label>
        <label class="row">Effets sonores <input type="range" min="0" max="1" step="0.05" value="${s.sfx}" data-set="sfx" /></label>
        <label class="row">Vibrations <input type="checkbox" class="toggle" data-set="vibrate"${s.vibrate ? ' checked' : ''} /></label>
        <label class="row">Tremblements d'écran <input type="checkbox" class="toggle" data-set="shake"${s.shake ? ' checked' : ''} /></label>
        <div class="row">Contrôles tactiles ${sel('touch', s.touch)}</div>
        <div class="row">Qualité graphique ${sel('quality', s.quality)}</div>
        <div class="row">Plein écran <button class="btn ghost" style="padding:6px 14px" data-a id="b-fs">Basculer</button></div>
        <div class="keys">
          <kbd>← → / Q D</kbd><span>Se déplacer</span>
          <kbd>Espace / K</kbd><span>Sauter</span>
          <kbd>J / X</kbd><span>Frapper (avec ↑ ↓ pour viser)</span>
          <kbd>Maj / L / C</kbd><span>Ruée</span>
          <kbd>E / I</kbd><span>Écho</span>
          <kbd>R / H</kbd><span>Soin (3 notes de résonance)</span>
          <kbd>↑ / Z</kbd><span>Sonner une cloche, parler</span>
          <kbd>M / Tab</kbd><span>Carte</span>
          <kbd>Échap / P</kbd><span>Pause</span>
        </div>
        <div class="menu" style="margin:16px auto 0"><button class="btn" data-a id="b-back">Retour</button></div></div>`,
      'dim',
    );
    this.current = 'options';
    const changed = (): void => this.actions.settingsChanged(s);
    const rec = s as unknown as Record<string, unknown>;
    this.screen?.querySelectorAll<HTMLInputElement>('[data-set]').forEach((el) => {
      el.addEventListener('input', () => {
        const k = el.dataset.set as keyof Settings;
        rec[k] = el.type === 'checkbox' ? el.checked : Number(el.value);
        changed();
      });
    });
    this.screen?.querySelectorAll<HTMLElement>('[data-cycle]').forEach((el) => {
      const name = el.dataset.cycle as 'touch' | 'quality';
      const turn = (dir: number): void => {
        const list = choices[name] ?? [];
        const i = list.findIndex(([v]) => v === rec[name]);
        const next = list[(i + dir + list.length) % list.length];
        if (!next) return;
        rec[name] = next[0];
        el.textContent = `‹ ${next[1]} ›`;
        el.setAttribute('aria-label', `${labels[name]} : ${next[1]}`);
        changed();
      };
      el.addEventListener('click', () => turn(1));
      el.addEventListener('cycle', (e) => {
        this.actions.click();
        turn((e as CustomEvent<number>).detail);
      });
    });
    this.on('#b-fs', () => this.actions.fullscreen());
    this.on('#b-back', back);
    this.backFn = back;
    this.focusFirst();
  }

  pause(): void {
    this.mount(
      `<div class="panel" style="width:min(86vw,380px)"><h2>Pause</h2><div class="menu" style="margin:0 auto">
        <button class="btn" data-a id="b-resume">Reprendre</button>
        <button class="btn ghost" data-a id="b-map">Carte</button>
        <button class="btn ghost" data-a id="b-options">Options</button>
        <button class="btn ghost" data-a id="b-quit">Sauvegarder et quitter</button>
      </div></div>`,
      'dim',
    );
    this.current = 'pause';
    this.on('#b-resume', () => this.actions.resume());
    this.on('#b-map', () => this.actions.openMap());
    this.on('#b-options', () => this.options(() => this.pause()));
    this.on('#b-quit', () => this.actions.quitToTitle());
    this.backFn = () => this.actions.resume();
    this.focusFirst();
  }

  map(g: GameState): void {
    const relics = ABILITY_ORDER.map((a) => {
      const owned = !!g.progress.abilities[a];
      return `<span title="${esc(ABILITIES[a].name)}" style="display:inline-block;width:30px;height:30px;margin:0 3px;border-radius:50%;border:1px solid var(--bronze);${owned ? bg(ABILITIES[a].icon) : ''};background-size:contain;opacity:${owned ? 1 : 0.25}"></span>`;
    }).join('');
    this.mount(
      `<canvas></canvas><div class="map-title">Carte de Résonance</div>
       <div style="position:absolute;bottom:12px;left:0;right:0;text-align:center;pointer-events:none">${relics}</div>
       <button class="btn ghost close" data-a id="b-close">Fermer</button>`,
      'dim map-screen',
    );
    this.current = 'map';
    this.mapCanvas = this.screen?.querySelector('canvas') ?? null;
    this.on('#b-close', () => this.actions.resume());
    this.backFn = () => this.actions.resume();
    this.focusFirst();
  }

  ending(g: GameState): void {
    const p = g.progress;
    this.mount(
      `<div class="panel ending"><h2>Le Grand Carillon chante</h2>
        <p>La Sourdine s'est tue. D'un bout à l'autre de Résonance, les cloches s'éveillent une à une, et la cité engloutie se souvient de sa voix.</p>
        <div class="stats">
          <span>Temps</span><span>${formatTime(p.playFrames)}</span>
          <span>Complétion</span><span>${completion(p)} %</span>
          <span>Chutes</span><span>${p.deaths}</span>
          <span>Notes d'écho</span><span>${p.notes}</span>
        </div>
        <p style="font-style:italic;color:var(--mute)">Merci d'avoir joué à Résonance.</p>
        <div class="menu" style="margin:10px auto 0"><button class="btn" data-a id="b-title">Retour au titre</button></div></div>`,
      'dim',
    );
    this.current = 'ending';
    this.on('#b-title', () => this.actions.quitToTitle());
    this.focusFirst();
  }

  /** Superpositions liées à l'état du jeu (dialogue, bannière, boutique, mort). */
  syncOverlay(g: GameState | null): void {
    let key = '';
    if (g && this.current === 'none') {
      if (g.mode === 'dialog' && g.dialog) key = `d:${g.dialog.speaker}:${g.dialog.index}`;
      else if (g.mode === 'banner' && g.banner) key = `b:${g.banner.title}:${g.banner.timer > 40 ? 1 : 0}`;
      else if (g.mode === 'shop') key = `s:${g.progress.notes}:${Object.keys(g.progress.shop).join(',')}`;
      else if (g.mode === 'dead' && g.modeTimer > 30) key = 'dead';
    }
    if (key === this.overlayKey) return;
    const wasShop = this.overlayKey.startsWith('s:');
    this.overlayKey = key;
    // Boutique redessinée après un achat : on garde la cible du clavier ou de la manette.
    const focused = this.overlay?.contains(document.activeElement) ? (document.activeElement as HTMLElement) : null;
    const focusKey = focused?.dataset.buy ?? focused?.id ?? '';
    this.overlay?.remove();
    this.overlay = null;
    if (!key || !g) return;
    const el = document.createElement('div');
    el.className = 'screen';
    if (g.mode === 'dialog' && g.dialog) {
      const d = g.dialog;
      el.style.alignItems = 'flex-end';
      el.innerHTML = `<div class="dialog"><div class="portrait" style="${bg(d.portrait)}"></div><div class="box">
        <div class="who">${esc(d.speaker)}</div><div class="text">${esc(d.lines[d.index] ?? '')}</div><div class="next">▼</div></div></div>`;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.actions.advanceDialog();
      });
    } else if (g.mode === 'banner' && g.banner) {
      const b = g.banner;
      el.classList.add('dim');
      el.innerHTML = `<div class="panel banner"><div class="icon" style="${bg(b.icon)}"></div><h2>${esc(b.title)}</h2><p>${esc(b.text)}</p>
        ${b.timer > 40 ? '<div class="hint" style="position:static">Touche ou appuie sur Saut pour continuer</div>' : ''}</div>`;
      el.addEventListener('pointerdown', (e) => {
        e.preventDefault();
        this.actions.dismissBanner();
      });
    } else if (g.mode === 'shop') {
      el.classList.add('dim');
      const items = SHOP.map((it) => {
        const owned = !!g.progress.shop[it.id];
        const poor = g.progress.notes < it.price;
        return `<div class="shop-item"><div class="ic" style="${bg(it.icon)}"></div><div class="t"><b>${esc(it.name)}</b>${esc(it.text)}</div>
          <button class="btn" data-a data-buy="${it.id}"${owned || poor ? ' disabled' : ''}>${owned ? 'Acquis' : `${it.price} ♪`}</button></div>`;
      }).join('');
      el.innerHTML = `<div class="panel"><h2>Échoppe de Tintin</h2><p style="text-align:center;margin:-4px 0 12px">Tes notes d'écho : <b style="color:var(--teal)">${g.progress.notes}</b></p>${items}
        <div class="menu" style="margin:12px auto 0"><button class="btn ghost" data-a id="b-close">Partir</button></div></div>`;
      el.querySelectorAll<HTMLElement>('[data-buy]').forEach((b) => b.addEventListener('click', () => this.actions.buy(b.dataset.buy ?? '')));
      el.querySelector('#b-close')?.addEventListener('click', () => this.actions.closeShop());
      // À l'ouverture, « Partir » a le focus : Espace ou A quittent comme avant, les flèches mènent aux articles.
      queueMicrotask(() => {
        const keep = wasShop && focusKey ? el.querySelector<HTMLElement>(`[data-buy="${focusKey}"]:not([disabled]), #${focusKey}`) : null;
        (keep ?? el.querySelector<HTMLElement>('#b-close'))?.focus({ preventScroll: true });
      });
    } else if (key === 'dead') {
      el.style.pointerEvents = 'none';
      el.innerHTML = '<div class="death">Le silence t\'emporte<small>La dernière cloche sonnée te rappelle…</small></div>';
    }
    this.root.appendChild(el);
    this.overlay = el;
  }
}
