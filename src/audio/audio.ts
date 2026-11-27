import type { GameEvent, ZoneId } from '../core/types';

/**
 * Son entièrement synthétisé (Web Audio) : cloches FM, nappes, percussions.
 * Musique générative par zone + effets liés aux événements du jeu.
 */
interface ZoneMusic { root: number; scale: number[]; tempo: number; pad: OscillatorType; bright: number; prog: number[] }

const MUSIC: Record<ZoneId | 'boss' | 'title', ZoneMusic> = {
  title: { root: 57, scale: [0, 2, 3, 7, 9, 10], tempo: 70, pad: 'sine', bright: 0.7, prog: [0, 5, 3, 7] },
  sanctuaire: { root: 57, scale: [0, 2, 3, 7, 9], tempo: 64, pad: 'sine', bright: 0.6, prog: [0, 3, 5, 3] },
  ambre: { root: 52, scale: [0, 2, 3, 5, 7, 10], tempo: 78, pad: 'triangle', bright: 0.8, prog: [0, -2, -4, -2] },
  fonge: { root: 55, scale: [0, 3, 5, 7, 10], tempo: 72, pad: 'sine', bright: 1, prog: [0, 5, 3, -2] },
  aqueduc: { root: 50, scale: [0, 2, 5, 7, 9], tempo: 68, pad: 'sine', bright: 0.9, prog: [0, 7, 5, 2] },
  fonderie: { root: 45, scale: [0, 1, 5, 7, 8], tempo: 90, pad: 'sawtooth', bright: 0.5, prog: [0, 1, 0, -4] },
  beffroi: { root: 60, scale: [0, 2, 4, 7, 9, 11], tempo: 76, pad: 'triangle', bright: 1.2, prog: [0, 5, 9, 7] },
  boss: { root: 45, scale: [0, 1, 3, 7, 8], tempo: 132, pad: 'sawtooth', bright: 0.7, prog: [0, -4, -2, 1] },
};

const midi = (n: number): number => 440 * Math.pow(2, (n - 69) / 12);

export class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private reverb: ConvolverNode | null = null;
  private track: keyof typeof MUSIC | null = null;
  private nextBeat = 0;
  private beat = 0;
  private timer: number | null = null;
  musicVolume = 0.6;
  sfxVolume = 0.8;
  private noiseBuf: AudioBuffer | null = null;

  /** À appeler sur un geste de l'utilisateur (règle des navigateurs). */
  unlock(): void {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') void this.ctx.resume();
      return;
    }
    const AC = (globalThis.AudioContext ?? (globalThis as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext);
    if (!AC) return;
    const ctx = new AC();
    this.ctx = ctx;
    this.master = ctx.createGain();
    this.master.gain.value = 0.8;
    this.master.connect(ctx.destination);
    this.reverb = ctx.createConvolver();
    this.reverb.buffer = this.impulse(2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    this.reverb.connect(wet).connect(this.master);
    this.musicBus = ctx.createGain();
    this.musicBus.gain.value = this.musicVolume * 0.5;
    this.musicBus.connect(this.master);
    this.musicBus.connect(this.reverb);
    this.sfxBus = ctx.createGain();
    this.sfxBus.gain.value = this.sfxVolume;
    this.sfxBus.connect(this.master);
    this.sfxBus.connect(this.reverb);
    this.noiseBuf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    this.timer = window.setInterval(() => this.schedule(), 50);
  }

  setVolumes(music: number, sfx: number): void {
    this.musicVolume = music;
    this.sfxVolume = sfx;
    if (this.musicBus) this.musicBus.gain.value = music * 0.5;
    if (this.sfxBus) this.sfxBus.gain.value = sfx;
  }

  suspend(on: boolean): void {
    if (!this.ctx) return;
    if (on) void this.ctx.suspend();
    else void this.ctx.resume();
  }

  private impulse(seconds: number): AudioBuffer {
    const ctx = this.ctx as AudioContext;
    const len = Math.floor(ctx.sampleRate * seconds);
    const buf = ctx.createBuffer(2, len, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const d = buf.getChannelData(c);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
    }
    return buf;
  }

  play(track: keyof typeof MUSIC): void {
    if (this.track === track) return;
    this.track = track;
    this.beat = 0;
    if (this.ctx) this.nextBeat = this.ctx.currentTime + 0.1;
  }

  /** Cloche FM : porteuse + modulateur inharmonique, longue décroissance. */
  private bell(freq: number, when: number, vol: number, dur: number, bus: GainNode | null, ratio = 3.5): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const car = ctx.createOscillator();
    const mod = ctx.createOscillator();
    const modGain = ctx.createGain();
    const amp = ctx.createGain();
    car.frequency.value = freq;
    mod.frequency.value = freq * ratio;
    modGain.gain.setValueAtTime(freq * 2.2, when);
    modGain.gain.exponentialRampToValueAtTime(freq * 0.05, when + dur * 0.6);
    amp.gain.setValueAtTime(0.0001, when);
    amp.gain.exponentialRampToValueAtTime(vol, when + 0.006);
    amp.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    mod.connect(modGain).connect(car.frequency);
    car.connect(amp).connect(bus);
    car.start(when);
    mod.start(when);
    car.stop(when + dur + 0.05);
    mod.stop(when + dur + 0.05);
  }

  private tone(freq: number, when: number, vol: number, dur: number, type: OscillatorType, bus: GainNode | null, slide = 0, attack = 0.005): void {
    const ctx = this.ctx;
    if (!ctx || !bus) return;
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    o.type = type;
    o.frequency.setValueAtTime(freq, when);
    if (slide) o.frequency.exponentialRampToValueAtTime(Math.max(20, freq * slide), when + dur);
    g.gain.setValueAtTime(0.0001, when);
    g.gain.exponentialRampToValueAtTime(vol, when + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    if (type === 'sawtooth' || type === 'square') {
      const f = ctx.createBiquadFilter();
      f.type = 'lowpass';
      f.frequency.value = 900;
      o.connect(f).connect(g).connect(bus);
    } else o.connect(g).connect(bus);
    o.start(when);
    o.stop(when + dur + 0.05);
  }

  private noise(when: number, vol: number, dur: number, freq: number, q = 1, type: BiquadFilterType = 'bandpass'): void {
    const ctx = this.ctx;
    if (!ctx || !this.sfxBus || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.value = freq;
    f.Q.value = q;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f).connect(g).connect(this.sfxBus);
    src.start(when, Math.random() * 0.5);
    src.stop(when + dur + 0.05);
  }

  private schedule(): void {
    const ctx = this.ctx;
    if (!ctx || !this.track || ctx.state !== 'running') return;
    const m = MUSIC[this.track];
    const spb = 60 / m.tempo / 2; // croches
    while (this.nextBeat < ctx.currentTime + 0.25) {
      const t = this.nextBeat;
      const bar = Math.floor(this.beat / 16);
      const chord = m.prog[bar % m.prog.length] ?? 0;
      const step = this.beat % 16;
      const deg = (k: number): number => {
        const n = m.scale.length;
        const oct = Math.floor(k / n);
        return m.root + chord + (m.scale[((k % n) + n) % n] ?? 0) + oct * 12;
      };
      if (step === 0) {
        // nappe d'accord
        for (const k of [0, 2, 4]) this.tone(midi(deg(k) - 12), t, 0.05, spb * 16, m.pad, this.musicBus, 0, 0.8);
        this.tone(midi(deg(0) - 24), t, 0.08, spb * 16, 'sine', this.musicBus, 0, 0.3);
      }
      // arpège de cloches, motif pseudo-aléatoire stable
      const pattern = (this.beat * 7 + bar * 3) % 11;
      if (step % 2 === 0 || pattern < 3) {
        const k = [0, 2, 4, 5, 4, 2, 7, 4][(step + bar) % 8] ?? 0;
        if (pattern !== 5) this.bell(midi(deg(k) + 12), t, 0.05 * m.bright, 1.6, this.musicBus);
      }
      if (this.track === 'boss' || this.track === 'fonderie') {
        if (step % 4 === 0) this.tone(70, t, 0.25, 0.18, 'sine', this.musicBus, 0.4);
        if (step % 4 === 2 && this.track === 'boss') this.noiseMusic(t, 0.05, 0.08);
      }
      this.beat++;
      this.nextBeat += spb;
    }
  }

  private noiseMusic(when: number, vol: number, dur: number): void {
    const ctx = this.ctx;
    if (!ctx || !this.musicBus || !this.noiseBuf) return;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter();
    f.type = 'highpass';
    f.frequency.value = 5000;
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, when);
    g.gain.exponentialRampToValueAtTime(0.0001, when + dur);
    src.connect(f).connect(g).connect(this.musicBus);
    src.start(when);
    src.stop(when + dur + 0.02);
  }

  /** Effets sonores déclenchés par les événements de la simulation. */
  onEvents(events: GameEvent[]): void {
    const ctx = this.ctx;
    if (!ctx || ctx.state !== 'running') return;
    const t = ctx.currentTime + 0.005;
    const sfx = this.sfxBus;
    for (const e of events) {
      switch (e.type) {
        case 'jump': this.tone(330, t, 0.12, 0.12, 'triangle', sfx, 1.8); break;
        case 'airjump': this.bell(880, t, 0.12, 0.5, sfx, 2.4); break;
        case 'walljump': this.tone(280, t, 0.12, 0.1, 'triangle', sfx, 1.6); this.noise(t, 0.08, 0.06, 2000); break;
        case 'land': this.noise(t, 0.12, 0.08, 400, 0.8, 'lowpass'); break;
        case 'dash': this.noise(t, 0.2, 0.22, 1800, 0.6); this.tone(500, t, 0.06, 0.2, 'sine', sfx, 0.5); break;
        case 'attack': this.noise(t, 0.12, 0.09, 3500, 1.4); this.bell(1320, t, 0.035, 0.25, sfx, 1.41); break;
        case 'hit': this.bell(660, t, 0.18, 0.5, sfx, 2.76); this.noise(t, 0.12, 0.05, 1200); break;
        case 'boss_hit': this.bell(220, t, 0.22, 0.8, sfx, 2.76); this.noise(t, 0.12, 0.06, 900); break;
        case 'clang': this.bell(1560, t, 0.15, 0.6, sfx, 1.83); break;
        case 'kill': this.bell(440, t, 0.15, 1, sfx, 3.5); this.bell(660, t + 0.06, 0.1, 1, sfx, 3.5); break;
        case 'hurt': this.tone(180, t, 0.3, 0.3, 'sawtooth', sfx, 0.4); this.noise(t, 0.2, 0.15, 600); break;
        case 'die': this.tone(220, t, 0.25, 1.6, 'sawtooth', sfx, 0.25); break;
        case 'echo':
          for (const [i, f] of [523, 659, 784, 1047].entries()) this.bell(f, t + i * 0.03, 0.12, 1.8, sfx, 2.0);
          break;
        case 'break': this.noise(t, 0.3, 0.35, 2600, 0.5); this.bell(1800, t, 0.06, 0.4, sfx, 1.2); break;
        case 'plunge': this.tone(600, t, 0.12, 0.25, 'sine', sfx, 0.3); break;
        case 'slam': this.tone(90, t, 0.4, 0.35, 'sine', sfx, 0.5); this.noise(t, 0.25, 0.25, 300, 0.7, 'lowpass'); break;
        case 'pickup_note': this.bell(1568 + Math.random() * 200, t, 0.05, 0.4, sfx, 3); break;
        case 'pickup_item':
        case 'chest':
          [523, 659, 784, 1047, 1319].forEach((f, i) => this.bell(f, t + i * 0.08, 0.1, 1.4, sfx, 3.5));
          break;
        case 'ability':
          [392, 523, 659, 784, 1047, 1319, 1568].forEach((f, i) => this.bell(f, t + i * 0.09, 0.12, 2.2, sfx, 3.5));
          break;
        case 'heal': this.bell(784, t, 0.12, 1.2, sfx, 2); this.bell(1175, t + 0.1, 0.08, 1.2, sfx, 2); break;
        case 'rest': [262, 330, 392, 523].forEach((f, i) => this.bell(f, t + i * 0.25, 0.16, 3, sfx, 3.5)); break;
        case 'boss_start': this.tone(55, t, 0.4, 2, 'sawtooth', sfx, 0.7); this.noise(t, 0.2, 1.2, 200, 0.5, 'lowpass'); break;
        case 'boss_die': [110, 165, 220, 330, 440].forEach((f, i) => this.bell(f, t + i * 0.18, 0.2, 3.5, sfx, 3.5)); break;
        case 'shoot': this.tone(700, t, 0.06, 0.12, 'sine', sfx, 0.5); break;
        case 'door': this.tone(120, t, 0.2, 1.2, 'triangle', sfx, 1.5); break;
        case 'talk': this.bell(988, t, 0.06, 0.3, sfx, 2); break;
        case 'hazard': this.noise(t, 0.2, 0.3, 500, 0.5); break;
        case 'phase': this.tone(60, t, 0.5, 2.5, 'sawtooth', sfx, 0.5); break;
        case 'ending': [262, 330, 392, 523, 659, 784, 1047].forEach((f, i) => this.bell(f, t + i * 0.3, 0.18, 4, sfx, 3.5)); break;
        default: break;
      }
    }
  }

  uiClick(): void {
    if (!this.ctx) return;
    this.bell(1175, this.ctx.currentTime + 0.005, 0.05, 0.35, this.sfxBus, 2);
  }

  dispose(): void {
    if (this.timer !== null) clearInterval(this.timer);
  }
}
