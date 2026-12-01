import './style.css';
import { AudioEngine } from './audio/audio';
import { decodeReplay, maskInput } from './bot/replay';
import { emptyInput, type InputFrame } from './core/input';
import type { AbilityId, BossId, GameEvent, GameState } from './core/types';
import { loadImages } from './render/assets';
import { Hud } from './render/hud';
import { Display } from './render/display';
import { Renderer } from './render/renderer';
import { browserStorage, SaveStore, SLOT_COUNT } from './save/save';
import { gameFromProgress, newGame, step } from './sim/game';
import { advanceDialog, buyItem, closeShop } from './sim/interact';
import { loadRoom, placePlayerAt } from './sim/roomload';
import { getRoom } from './world/world';
import { Controls, isTouchDevice } from './ui/controls';
import { Coach } from './ui/coach';
import { toggleFullscreen } from './ui/dom';
import { guideFinished, guideTarget, newGuide, noteGuide } from './ui/guide';
import { Ui } from './ui/menus';
import { MenuNav } from './ui/menunav';
import { loadSettings, saveSettings, type Settings } from './ui/settings';
import { initNatif, type JeuNatif } from './native/natif';
import type { ActionRetour, EtatRetour } from './native/retour';
import { VERSION } from './native/version';
const STEP_MS = 1000 / 60;

/** Application : boucle à pas fixe, écrans, sauvegarde, audio et rendu. */
class App implements JeuNatif {
  private canvas = document.getElementById('game') as HTMLCanvasElement;
  private ctx = this.canvas.getContext('2d', { alpha: false }) as CanvasRenderingContext2D;
  private renderer = new Renderer(this.ctx);
  private hud = new Hud();
  private audio = new AudioEngine();
  private controls = new Controls();
  private storage = browserStorage();
  private store = new SaveStore(this.storage);
  private settings: Settings = loadSettings(this.storage);
  private ui: Ui;
  g: GameState | null = null;
  private slot = 0;
  private paused = false;
  private acc = 0;
  private last = 0;
  private time = 0;
  private frameEvents: GameEvent[] = [];
  private lastRoom = '';
  private lastMode = '';
  private display = new Display(this.canvas, this.renderer);
  private coach = new Coach(document.getElementById('coach') as HTMLElement, document.getElementById('touch') as HTMLElement);
  /** Gestes du premier guidage faits dans la partie en cours. */
  private guide = newGuide();
  /** Compteurs de la boucle pour les tests : pas simulés, temps abandonné (onglet figé, retard rattrapé). */
  private loop = { steps: 0, lostMs: 0, workMs: 0, frames: 0 };
  /** Entrées forcées (tests de bout en bout), prioritaires sur les contrôles. */
  scripted: InputFrame[] = [];

  constructor() {
    this.ui = new Ui(document.getElementById('ui') as HTMLElement, {
      startSlot: (s, fresh) => this.start(s, fresh),
      deleteSlot: (s) => this.store.remove(s),
      slots: () => Array.from({ length: SLOT_COUNT }, (_, i) => this.store.summary(i)),
      settingsChanged: (s) => this.applySettings(s),
      resume: () => this.resume(),
      quitToTitle: () => this.quitToTitle(),
      openMap: () => this.g && this.ui.map(this.g),
      buy: (id) => this.g && buyItem(this.g, id),
      closeShop: () => this.g && closeShop(this.g),
      advanceDialog: () => this.g?.mode === 'dialog' && advanceDialog(this.g),
      dismissBanner: () => {
        const g = this.g;
        if (g?.mode === 'banner' && g.banner && g.banner.timer > 40) {
          g.banner = null;
          g.mode = 'play';
        }
      },
      click: () => {
        this.audio.unlock();
        this.audio.uiClick();
      },
      fullscreen: toggleFullscreen,
    }, this.settings);
    const nav = new MenuNav(this.ui);
    this.nav = nav;
    this.controls.menuKey = (e) => nav.key(e);
    this.controls.menuActive = () => this.ui.menuActive();
  }

  private nav: MenuNav;

  async boot(): Promise<void> {
    this.controls.attach(window);
    this.controls.onAnyInput = () => this.audio.unlock();
    window.addEventListener('pointerdown', () => this.audio.unlock(), { passive: true });
    this.controls.buildTouch(document.getElementById('touch') as HTMLElement);
    this.applySettings(this.settings);
    window.addEventListener('resize', () => this.resize());
    window.visualViewport?.addEventListener('resize', () => this.resize());
    this.resize();
    document.addEventListener('visibilitychange', () => this.veille(document.hidden));
    window.addEventListener('pagehide', () => this.persist());
    this.ui.loading(0, 1);
    await loadImages(`${import.meta.env.BASE_URL}assets/img/`, (d, t) => this.ui.loading(d, t));
    document.getElementById('rotate')?.classList.add('enabled');
    this.ui.title(VERSION);
    this.audio.play('title');
    requestAnimationFrame((t) => this.frame(t));
  }

  /** Arrière-plan (onglet caché, appli Android derrière) : partie enregistrée, pause, son coupé. */
  veille(hidden: boolean): void {
    if (hidden) {
      this.persist();
      if (this.g && this.ui.current === 'none') this.pause();
    }
    this.audio.suspend(hidden);
  }

  /** Appli Android : le bouton retour suit actionRetour(). */
  etatRetour(): EtatRetour {
    return { menu: this.ui.menuName(), mode: this.g?.mode ?? null };
  }

  retour(a: Exclude<ActionRetour, 'quitter'>): void {
    if (a === 'menu') this.ui.back();
    else if (a === 'pause') this.pause();
    else if (a === 'titre') this.quitToTitle();
  }

  private resize(): void {
    this.display.resize(this.settings.quality === 'low');
    if (this.ui.mapCanvas) this.display.sizeMapCanvas(this.ui.mapCanvas);
  }

  /** Sauvegarde ; un échec (stockage plein ou bloqué) affiche un bandeau jusqu'à la prochaine réussite. */
  private saveNow(g: GameState): void {
    this.ui.saveWarning(!this.store.save(this.slot, g.progress));
  }

  private applySettings(s: Settings): void {
    this.settings = s;
    this.audio.setVolumes(s.music, s.sfx);
    this.controls.vibrate = s.vibrate;
    const touch = s.touch === 'on' || (s.touch === 'auto' && isTouchDevice());
    this.controls.setTouchVisible(touch && !!this.g && this.ui.current === 'none');
    this.renderer.quality = s.quality === 'low' ? 0.6 : 1;
    this.renderer.particles.density = s.quality === 'low' ? 0.4 : 1;
    saveSettings(this.storage, s);
  }

  private touchWanted(): boolean {
    return this.settings.touch === 'on' || (this.settings.touch === 'auto' && isTouchDevice());
  }

  private start(slot: number, fresh: boolean, seed?: number): void {
    this.slot = slot;
    let g: GameState | null = null;
    if (!fresh) {
      const r = this.store.load(slot);
      if (r.ok) g = gameFromProgress(r.progress);
    }
    if (!g) {
      g = newGame(seed ?? (Date.now() & 0xffff) + 1);
      this.slot = slot;
      this.saveNow(g);
    }
    // Le guidage ne revient pas : un joueur qui l'a déjà fait sur un autre emplacement ne le revoit pas.
    if (fresh && Array.from({ length: SLOT_COUNT }, (_, i) => this.store.summary(i)).some((s) => s.progress?.tutorialDone)) g.progress.tutorialDone = true;
    this.guide = newGuide();
    this.g = g;
    this.settings.lastSlot = slot;
    saveSettings(this.storage, this.settings);
    this.ui.clearScreen();
    this.paused = false;
    this.lastRoom = '';
    this.renderer.updateCamera(g, true);
    this.controls.setTouchVisible(this.touchWanted());
    this.controls.syncAbilities(g.progress.abilities);
  }

  private persist(): void {
    if (this.g && this.g.mode !== 'ending') this.saveNow(this.g);
  }

  private pause(): void {
    if (!this.g || this.g.mode === 'ending') return;
    this.paused = true;
    this.controls.setTouchVisible(false);
    this.ui.pause();
  }

  private resume(): void {
    this.paused = false;
    this.ui.clearScreen();
    this.controls.setTouchVisible(this.touchWanted());
    this.acc = 0;
  }

  private quitToTitle(): void {
    this.persist();
    this.g = null;
    this.paused = false;
    this.controls.setTouchVisible(false);
    this.ui.syncOverlay(null);
    this.ui.title(VERSION);
    this.audio.play('title');
  }

  private handleMenus(): void {
    // Manette : dans un menu, elle navigue ; en jeu, Start et Select ouvrent pause et carte.
    const pad = this.controls.pollPad();
    if (this.controls.menuOpen) this.nav.pad(pad);
    else {
      if (pad.start) this.controls.pushMenu('pause');
      if (pad.select) this.controls.pushMenu('map');
    }
    const m = this.controls.takeMenu();
    this.handleMenuRequests(m.pause, m.map);
    this.controls.setMenuOpen(this.ui.menuActive());
  }

  private handleMenuRequests(pause: boolean, map: boolean): void {
    if (!this.g) return;
    if (pause) {
      if (this.ui.current === 'none') this.pause();
      else if (this.ui.current === 'pause' || this.ui.current === 'map') this.resume();
    }
    if (map) {
      if (this.ui.current === 'none' && this.g.mode === 'play') {
        this.paused = true;
        this.controls.setTouchVisible(false);
        this.ui.map(this.g);
      } else if (this.ui.current === 'map') this.resume();
    }
  }

  private simulate(g: GameState): void {
    const held = this.scripted.length > 0 ? (this.scripted.shift() as InputFrame) : this.controls.read();
    if (!g.progress.tutorialDone && g.mode === 'play') {
      noteGuide(this.guide, held);
      if (guideFinished(this.guide)) {
        g.progress.tutorialDone = true;
        g.saveRequested = true;
      }
    }
    step(g, held);
    for (const e of g.events) this.frameEvents.push(e);
    if (g.saveRequested) {
      g.saveRequested = false;
      this.saveNow(g);
    }
  }

  private frame(now: number): void {
    requestAnimationFrame((t) => this.frame(t));
    const raw = now - (this.last || now);
    const dt = Math.min(100, raw);
    this.last = now;
    this.loop.lostMs += raw - dt;
    const t0 = performance.now();
    if (this.settings.quality === 'auto' && this.g && !this.paused) this.display.trackPerf(dt);
    this.handleMenus();
    const g = this.g;
    if (!g) {
      this.coach.show(null, false);
      this.drawIdle();
      return;
    }
    this.frameEvents.length = 0;
    if (!this.paused) {
      this.acc += dt;
      let n = 0;
      while (this.acc >= STEP_MS && n < 5) {
        this.simulate(g);
        this.acc -= STEP_MS;
        n++;
        this.time++;
      }
      this.loop.steps += n;
      if (n === 5) {
        this.loop.lostMs += this.acc;
        this.acc = 0;
      }
    }
    this.afterSteps(g);
    this.render(g);
    this.loop.workMs += performance.now() - t0;
    this.loop.frames++;
  }

  private afterSteps(g: GameState): void {
    if (g.roomId !== this.lastRoom) {
      this.lastRoom = g.roomId;
      this.hud.roomEntered(g);
      this.controls.syncAbilities(g.progress.abilities);
    }
    if (this.hasEvent('ability')) this.controls.syncAbilities(g.progress.abilities);
    if (this.hasEvent('hurt')) this.controls.buzz(40);
    if (this.hasEvent('boss_die') || this.hasEvent('slam')) this.controls.buzz(70);
    this.audio.onEvents(this.frameEvents);
    this.audio.play(g.bossActive ? 'boss' : getRoom(g.roomId).def.zone);
    if (g.mode !== this.lastMode) {
      this.lastMode = g.mode;
      const overlayMode = g.mode === 'dialog' || g.mode === 'banner' || g.mode === 'shop' || g.mode === 'ending';
      this.controls.setTouchVisible(this.touchWanted() && !overlayMode && this.ui.current === 'none');
      if (g.mode === 'ending' && g.endingTimer === 0) {
        this.saveNow(g);
      }
    }
    if (g.mode === 'ending' && g.endingTimer > 150 && this.ui.current !== 'ending') {
      this.controls.setTouchVisible(false);
      this.ui.ending(g);
    }
    this.ui.syncOverlay(g);
    const menu = this.paused || this.ui.current !== 'none';
    this.coach.show(guideTarget(g.progress.tutorialDone, g.mode, menu, this.guide), this.controls.touchVisible);
  }

  private hasEvent(type: GameEvent['type']): boolean {
    for (const e of this.frameEvents) if (e.type === type) return true;
    return false;
  }

  private render(g: GameState): void {
    if (!this.settings.shake) g.shake = 0;
    const events = g.events;
    g.events = this.frameEvents;
    this.renderer.updateCamera(g);
    this.renderer.draw(g, this.time);
    g.events = events;
    this.hud.draw(this.ctx, g, this.renderer.viewW, this.renderer.viewH, this.time);
    if (g.mode === 'ending') {
      const a = Math.min(0.85, g.endingTimer / 150);
      this.ctx.fillStyle = `rgba(255,236,190,${a * 0.6})`;
      this.ctx.fillRect(0, 0, this.renderer.viewW, this.renderer.viewH);
    }
    if (this.ui.mapCanvas) this.display.drawMapCanvas(this.ui.mapCanvas, g, this.time);
  }

  private drawIdle(): void {
    // Écran titre : fond sombre animé derrière le DOM.
    this.time++;
    const c = this.ctx;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#05060c';
    c.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  /** API de test (Playwright) : pilotage déterministe de la partie. */
  debugApi(): Record<string, unknown> {
    return {
      version: VERSION,
      state: () => this.g,
      ui: () => this.ui.current,
      start: (slot = 0, fresh = true) => this.start(slot, fresh),
      press: (frames: Partial<InputFrame>[]) => {
        for (const f of frames) this.scripted.push({ ...emptyInput(), ...f });
      },
      teleport: (room: string, x: number, feetY: number) => {
        if (!this.g) return;
        loadRoom(this.g, room);
        placePlayerAt(this.g, x, feetY);
        this.renderer.updateCamera(this.g, true);
      },
      grant: (abilities: AbilityId[], bosses: BossId[] = []) => {
        if (!this.g) return;
        for (const a of abilities) this.g.progress.abilities[a] = true;
        for (const b of bosses) this.g.progress.bosses[b] = true;
        this.controls.syncAbilities(this.g.progress.abilities);
      },
      save: () => this.persist(),
      /** Rejoue une partie enregistrée d'un seul tenant (le rendu reprend ensuite). */
      replay: (text: string) => {
        const r = decodeReplay(text);
        this.start(0, true, r.seed);
        const g = this.g as GameState;
        for (const m of r.masks) {
          this.scripted.push(maskInput(m));
          this.simulate(g);
          this.frameEvents.length = 0;
          if (g.mode === 'ending') break;
        }
        this.scripted = [];
        this.controls.syncAbilities(g.progress.abilities);
        return { mode: g.mode, frame: g.frame };
      },
      quality: () => this.renderer.quality,
      /**
       * Copie des compteurs de la boucle, datée de la dernière image traitée :
       * entre deux copies, les compteurs couvrent exactement l'écart de dates.
       */
      loop: () => ({ ...this.loop, now: this.last, paused: this.paused }),
    };
  }
}

const app = new App();
(window as unknown as { __kev: Record<string, unknown> }).__kev = app.debugApi();
initNatif(app);
void app.boot();
