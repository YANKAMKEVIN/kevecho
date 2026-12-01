import { COMBAT, TILE } from '../core/constants';
import { emptyInput, INPUT_KEYS, pressed, type InputFrame } from '../core/input';
import type { BossId, GameState, Progress } from '../core/types';
import { getRoom } from '../world/world';
import { T } from '../world/tiles';
import { geomOf, rectHitsHazard } from './collision';
import { BOSS_STATS, createBoss, updateBoss } from './bosses';
import { doEcho, hurtPlayer, plungeImpact, resolveCombat } from './combat';
import { updateEnemy } from './enemies';
import { emit } from './events';
import { advanceDialog, showBanner, updateInteractions, updatePickups } from './interact';
import { createPlayer, has, updatePlayer } from './player';
import { updateProjectiles } from './projectiles';
import { checkTransition, loadRoom, placePlayerAt, spawnPos } from './roomload';

export const START_ROOM = 'sanct';

export function newProgress(): Progress {
  return {
    abilities: {}, bosses: {}, fragments: {}, chests: {}, broken: {}, visited: {}, shop: {}, talked: {},
    notes: 0, maxHp: COMBAT.baseHp, bellRoom: START_ROOM, bellX: 0, bellY: 0, playFrames: 0, deaths: 0,
    tutorialDone: false,
  };
}

export function newGame(seed = 7): GameState {
  const g: GameState = {
    version: 1, frame: 0, rng: { seed }, mode: 'play', modeTimer: 0, roomId: START_ROOM, tiles: [],
    player: createPlayer(0, 0, COMBAT.baseHp), enemies: [], projectiles: [], pickups: [],
    progress: newProgress(), prevInput: emptyInput(), nextId: 1, events: [], dialog: null, banner: null,
    bossActive: null, bossIntro: 0, prompt: null, promptId: '', transitionFade: 0, shake: 0,
    saveRequested: false, endingTimer: 0,
  };
  const start = spawnPos(START_ROOM, '@') ?? { x: 64, y: 200 };
  const bell = spawnPos(START_ROOM, 'S') ?? start;
  g.progress.bellX = bell.x;
  g.progress.bellY = bell.y;
  loadRoom(g, START_ROOM);
  placePlayerAt(g, start.x, start.y);
  return g;
}

/** Reprend une partie à la dernière cloche à partir d'une progression. */
export function gameFromProgress(progress: Progress, seed = 7): GameState {
  const g = newGame(seed);
  g.progress = progress;
  respawnAtBell(g);
  return g;
}

export function respawnAtBell(g: GameState): void {
  const pr = g.progress;
  let roomId = pr.bellRoom;
  try {
    getRoom(roomId);
  } catch {
    roomId = START_ROOM;
  }
  loadRoom(g, roomId);
  g.player = createPlayer(0, 0, pr.maxHp);
  placePlayerAt(g, pr.bellX, pr.bellY);
  g.player.onGround = true;
  g.mode = 'play';
  g.dialog = null;
  g.banner = null;
}

/** Vrai si Lio chevauche (ou frôle) une herse d'arène : on attend qu'il l'ait franchie. */
function touchingLock(g: GameState): boolean {
  const r = getRoom(g.roomId);
  const p = g.player;
  const x0 = Math.floor((p.x - 6) / TILE);
  const x1 = Math.floor((p.x + p.w + 6) / TILE);
  const y0 = Math.floor((p.y - 6) / TILE);
  const y1 = Math.floor((p.y + p.h + 6) / TILE);
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) {
      if (x >= 0 && y >= 0 && x < r.w && y < r.h && r.tiles[y * r.w + x] === T.Lock) return true;
    }
  }
  return false;
}

function updateBossFlow(g: GameState): void {
  const room = getRoom(g.roomId);
  const id = room.def.boss as BossId | undefined;
  if (!id) return;
  const p = g.player;
  if (!g.bossActive && !g.progress.bosses[id]) {
    const s = room.spawns.find((sp) => sp.ch === 'B');
    if (!s) return;
    const tx = (p.x + p.w / 2) / TILE;
    if (!touchingLock(g) && p.onGround && Math.abs(tx - s.tx) <= 20) {
      g.enemies.push(createBoss(g, id, s.tx, s.ty, room.w));
      g.bossActive = id;
      g.bossIntro = 150;
      g.shake = 12;
      emit(g, 'boss_start', s.tx * TILE, s.ty * TILE, id);
    }
    return;
  }
  if (g.bossActive) {
    const boss = g.enemies.find((e) => e.boss);
    if (boss && boss.state === 'dying' && boss.t > 130) {
      g.enemies = g.enemies.filter((e) => e !== boss);
      finishBoss(g, g.bossActive, boss.x + boss.w / 2, boss.y + boss.h / 2);
    }
  }
}

const BOSS_REWARD: Partial<Record<BossId, 'elan' | 'echo' | 'plongeon'>> = { gardien: 'elan', reine: 'echo', leviathan: 'plongeon' };

function finishBoss(g: GameState, id: BossId, x: number, y: number): void {
  g.progress.bosses[id] = true;
  g.bossActive = null;
  g.enemies = g.enemies.filter((e) => !e.boss && e.kind !== 'sporelin');
  emit(g, 'door', x, y);
  const reward = BOSS_REWARD[id];
  const floorY = y + 10;
  if (reward && !g.progress.abilities[reward]) {
    g.pickups.push({ id: g.nextId++, kind: 'relic', x, y: Math.min(floorY, y), vx: 0, vy: 0, value: 1, ability: reward, key: reward, age: 0 });
  }
  if (id === 'sourdine') {
    const e = spawnPos(g.roomId, 'E');
    g.pickups.push({ id: g.nextId++, kind: 'carillon', x: e?.x ?? x, y: (e?.y ?? y) - 20, vx: 0, vy: 0, value: 1, age: 0 });
  }
  if (id === 'fondeur') {
    showBanner(g, 'La quatrième cloche chante', 'Au Sanctuaire, la porte du Beffroi Céleste s’est ouverte.', 'o_porte_scellee');
  }
  g.saveRequested = true;
}

function updateHazards(g: GameState): void {
  const p = g.player;
  if (p.hazardTimer > 0) {
    p.hazardTimer--;
    if (p.hazardTimer === 12) {
      p.x = p.safeX;
      p.y = p.safeY;
      p.vx = 0;
      p.vy = 0;
      p.dashTimer = 0;
      p.plunging = false;
    }
    return;
  }
  if (rectHitsHazard(geomOf(g), p)) {
    const wasInvuln = p.invuln > 0;
    p.invuln = 0;
    hurtPlayer(g, p.x + p.w / 2);
    if (wasInvuln) p.hp = Math.min(p.hp + 1, g.progress.maxHp); // pas de double peine
    p.hazardTimer = 28;
    emit(g, 'hazard', p.x + p.w / 2, p.y + p.h);
  }
}

/** Avance la simulation d'une frame. */
export interface StepOptions {
  /** false : ennemis figés, pas de boss (utilisé par le planificateur du bot). */
  ai?: boolean;
}

/** Tampon des appuis de l'image (réutilisé : pas d'allocation par image). */
const PRESS = emptyInput();

export function step(g: GameState, held: InputFrame, opts: StepOptions = {}): void {
  const ai = opts.ai !== false;
  const press = pressed(held, g.prevInput, PRESS);
  for (const k of INPUT_KEYS) g.prevInput[k] = held[k];
  g.events.length = 0;
  g.frame++;
  if (g.transitionFade > 0) g.transitionFade--;
  if (g.shake > 0) g.shake = Math.max(0, g.shake - 1);
  if (g.bossIntro > 0) g.bossIntro--;

  switch (g.mode) {
    case 'dialog':
      if (press.jump || press.attack || press.up) advanceDialog(g);
      return;
    case 'banner':
      if (g.banner) g.banner.timer++;
      if (g.banner && g.banner.timer > 40 && (press.jump || press.attack)) {
        g.banner = null;
        g.mode = 'play';
      }
      return;
    case 'shop':
      if (press.dash || press.jump) g.mode = 'play';
      return;
    case 'ending':
      g.endingTimer++;
      return;
    case 'dead':
      g.modeTimer++;
      if (g.modeTimer > 140) {
        g.progress.deaths++;
        respawnAtBell(g);
      }
      return;
    case 'play':
      break;
  }

  g.progress.playFrames++;
  const geom = geomOf(g);
  const p = g.player;
  if (p.hazardTimer > 0) {
    updateHazards(g);
  } else {
    updatePlayer(g, geom, held, press);
    if (press.echo && has(g, 'echo') && p.echoCooldown === 0 && p.hurtTimer === 0) doEcho(g, geom);
    if (g.events.some((e) => e.type === 'slam' && e.data === 'player')) plungeImpact(g, geom);
  }
  if (ai) {
    for (const e of g.enemies) {
      if (e.boss) updateBoss(g, geom, e);
      else updateEnemy(g, geom, e);
    }
    updateProjectiles(g, geom);
  }
  if (p.hazardTimer === 0) {
    if (ai) resolveCombat(g, geom);
    updateHazards(g);
  }
  updatePickups(g, geom);
  if (g.mode !== 'play') return;
  updateInteractions(g, press.up);
  if (g.mode !== 'play') return;
  if (ai) updateBossFlow(g);
  if (p.hazardTimer === 0) checkTransition(g);
  if (p.hp <= 0) {
    g.mode = 'dead';
    g.modeTimer = 0;
    emit(g, 'die', p.x + p.w / 2, p.y + p.h / 2);
  }
}

export function bossName(id: BossId): { name: string; title: string } {
  return BOSS_STATS[id];
}
