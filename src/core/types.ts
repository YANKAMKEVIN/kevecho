import type { InputFrame } from './input';

export type ZoneId = 'sanctuaire' | 'ambre' | 'fonge' | 'aqueduc' | 'fonderie' | 'beffroi';
export type AbilityId = 'elan' | 'agrippe' | 'echo' | 'envol' | 'plongeon';
export type BossId = 'gardien' | 'reine' | 'leviathan' | 'fondeur' | 'sourdine';
export type EnemyKind =
  | 'rampemousse' | 'chauvecloche' | 'sporelin' | 'luciodard' | 'crabegong'
  | 'meduse' | 'fondeux' | 'salamandre' | 'sentinelle' | 'spectre';
export type NpcId = 'mere' | 'tintin';

export interface Rect { x: number; y: number; w: number; h: number }

export interface Player extends Rect {
  vx: number;
  vy: number;
  facing: 1 | -1;
  onGround: boolean;
  coyote: number;
  jumpBuffer: number;
  jumping: boolean; // montée d'un saut encore « tenue »
  airJumps: number;
  canAirDash: boolean;
  dashTimer: number;
  dashDir: 1 | -1;
  dashCooldown: number;
  wallDir: -1 | 0 | 1;
  wallJumpLock: number;
  plunging: boolean;
  attackTimer: number;
  attackCooldown: number;
  attackDir: 'side' | 'up' | 'down';
  attackHits: number[];
  invuln: number;
  hurtTimer: number;
  hp: number;
  resonance: number;
  healTimer: number;
  echoCooldown: number;
  echoFlash: number;
  safeX: number;
  safeY: number;
  hazardTimer: number;
  animTime: number;
  landTimer: number;
}

export interface Enemy extends Rect {
  id: number;
  kind: EnemyKind | BossId;
  boss: boolean;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  facing: 1 | -1;
  state: string;
  t: number;
  flash: number;
  stun: number;
  homeX: number;
  homeY: number;
  onGround: boolean;
  /** Données propres au comportement (nombres uniquement : clonable). */
  d: Record<string, number>;
}

export interface Projectile {
  id: number;
  kind: 'orb' | 'spore' | 'ember' | 'water' | 'wave' | 'rock' | 'silence' | 'molten' | 'root' | 'bell';
  x: number;
  y: number;
  vx: number;
  vy: number;
  r: number;
  w?: number;
  h?: number;
  gravity: number;
  life: number;
  dmg: number;
  /** Phase d'avertissement (pas de dégât tant que > 0). */
  warn: number;
  homing?: number;
}

export interface Pickup {
  id: number;
  kind: 'note' | 'fragment' | 'relic' | 'carillon' | 'chest';
  x: number;
  y: number;
  vx: number;
  vy: number;
  value: number;
  ability?: AbilityId;
  key?: string; // identifiant de persistance (fragment/relique)
  age: number;
}

/** Progression persistante (sérialisée dans la sauvegarde). */
export interface Progress {
  abilities: Partial<Record<AbilityId, true>>;
  bosses: Partial<Record<BossId, true>>;
  fragments: Record<string, true>;
  chests: Record<string, true>;
  broken: Record<string, number[]>; // roomId -> index de tuiles détruites
  visited: Record<string, true>;
  shop: Record<string, true>;
  notes: number;
  maxHp: number;
  bellRoom: string;
  bellX: number;
  bellY: number;
  playFrames: number;
  deaths: number;
  talked: Record<string, number>;
  /** Premier geste guidé fait (main fantôme) : le guidage ne revient plus. */
  tutorialDone: boolean;
}

export type GameEventType =
  | 'jump' | 'airjump' | 'walljump' | 'land' | 'dash' | 'attack' | 'hit' | 'clang' | 'kill'
  | 'hurt' | 'die' | 'echo' | 'break' | 'plunge' | 'pickup_note' | 'pickup_item' | 'heal'
  | 'rest' | 'room' | 'boss_start' | 'boss_hit' | 'boss_die' | 'shoot' | 'slam' | 'save'
  | 'ability' | 'door' | 'talk' | 'ending' | 'hazard' | 'chest' | 'phase';

export interface GameEvent { type: GameEventType; x: number; y: number; data?: string }

export interface Dialog { speaker: string; portrait: string; lines: string[]; index: number }
export interface Banner { title: string; text: string; icon: string; timer: number }

export type Mode = 'play' | 'dialog' | 'banner' | 'shop' | 'dead' | 'ending';

export interface GameState {
  version: 1;
  frame: number;
  rng: { seed: number };
  mode: Mode;
  modeTimer: number;
  roomId: string;
  tiles: number[]; // tuiles vivantes de la salle courante
  player: Player;
  enemies: Enemy[];
  projectiles: Projectile[];
  pickups: Pickup[];
  progress: Progress;
  prevInput: InputFrame;
  nextId: number;
  events: GameEvent[];
  dialog: Dialog | null;
  banner: Banner | null;
  bossActive: BossId | null;
  bossIntro: number;
  prompt: 'bell' | 'npc' | 'shop' | null;
  promptId: string;
  transitionFade: number;
  shake: number;
  saveRequested: boolean;
  endingTimer: number;
}
