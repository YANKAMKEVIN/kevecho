/** Dimensions du monde (en pixels « monde », 1 tuile = 16 px). */
export const TILE = 16;
export const CELL_W = 30; // tuiles par cellule de carte (largeur)
export const CELL_H = 17; // tuiles par cellule de carte (hauteur)
export const VIEW_W = CELL_W * TILE; // 480
export const VIEW_H = CELL_H * TILE; // 272
export const FPS = 60;
export const DT = 1 / FPS;

/** Physique du joueur (unités : px et frames à 60 Hz). */
export const PHYS = {
  gravity: 0.42,
  maxFall: 7.2,
  runSpeed: 2.15,
  runAccel: 0.7,
  runDecel: 0.8,
  airAccel: 0.55,
  jumpVel: -7.8,
  jumpCut: 0.45,
  airJumpVel: -7.0,
  coyoteFrames: 6,
  jumpBufferFrames: 7,
  dashSpeed: 4.8,
  dashFrames: 13,
  dashCooldown: 22,
  wallSlideMax: 1.6,
  wallJumpVx: 3.0,
  wallJumpVy: -7.4,
  wallJumpLock: 9,
  plungeSpeed: 9.5,
  pogoVel: -6.6,
  playerW: 10,
  playerH: 22,
} as const;

export const COMBAT = {
  attackFrames: 16,
  attackActiveStart: 2,
  attackActiveEnd: 8,
  attackCooldown: 20,
  invulnFrames: 70,
  hurtLockFrames: 14,
  healFrames: 45,
  healCost: 3,
  maxResonance: 9,
  echoCooldown: 45,
  echoRadius: 52,
  baseHp: 5,
} as const;
