import { TILE } from '../core/constants';
import type { GameState, Rect } from '../core/types';
import { getRoom } from '../world/world';
import { isHazardTile, isSolidTile, T } from '../world/tiles';

export interface RoomGeom {
  w: number;
  h: number;
  tiles: number[];
  gateOpen: boolean;
  lockActive: boolean;
}

export function geomOf(g: GameState): RoomGeom {
  const room = getRoom(g.roomId);
  return {
    w: room.w,
    h: room.h,
    tiles: g.tiles,
    gateOpen: gateOpen(g),
    lockActive: g.bossActive !== null,
  };
}

export function gateOpen(g: GameState): boolean {
  const b = g.progress.bosses;
  return !!(b.gardien && b.reine && b.leviathan && b.fondeur);
}

export function tileAt(geom: RoomGeom, tx: number, ty: number): number {
  if (tx < 0 || ty < 0 || tx >= geom.w || ty >= geom.h) {
    // Hors salle : on prolonge la tuile du bord (les ouvertures restent ouvertes).
    const cx = Math.min(geom.w - 1, Math.max(0, tx));
    const cy = Math.min(geom.h - 1, Math.max(0, ty));
    const edge = geom.tiles[cy * geom.w + cx] ?? T.Solid;
    return edge === T.Solid ? T.Solid : T.Empty;
  }
  return geom.tiles[ty * geom.w + tx] ?? T.Empty;
}

export function solidAt(geom: RoomGeom, tx: number, ty: number): boolean {
  return isSolidTile(tileAt(geom, tx, ty), geom.gateOpen, geom.lockActive);
}

export function rectHitsSolid(geom: RoomGeom, r: Rect): boolean {
  const x0 = Math.floor(r.x / TILE);
  const x1 = Math.floor((r.x + r.w - 0.001) / TILE);
  const y0 = Math.floor(r.y / TILE);
  const y1 = Math.floor((r.y + r.h - 0.001) / TILE);
  for (let ty = y0; ty <= y1; ty++) for (let tx = x0; tx <= x1; tx++) if (solidAt(geom, tx, ty)) return true;
  return false;
}

export function rectHitsHazard(geom: RoomGeom, r: Rect): boolean {
  // Boîte réduite : on pardonne les frôlements.
  const m = 3;
  const x0 = Math.floor((r.x + m) / TILE);
  const x1 = Math.floor((r.x + r.w - m) / TILE);
  const y0 = Math.floor((r.y + m) / TILE);
  const y1 = Math.floor((r.y + r.h - 1) / TILE);
  for (let ty = y0; ty <= y1; ty++) {
    for (let tx = x0; tx <= x1; tx++) {
      const t = tileAt(geom, tx, ty);
      if (!isHazardTile(t)) continue;
      if (t === T.Spike) {
        // Les pics n'occupent que la moitié basse de la tuile.
        if (r.y + r.h > ty * TILE + 7) return true;
      } else if (r.y + r.h > ty * TILE + 6) return true;
    }
  }
  return false;
}

export interface MoveResult {
  hitX: boolean;
  hitY: boolean;
  landed: boolean;
  ceiling: boolean;
}

/**
 * Déplace un rectangle dans la salle avec collisions par tuiles.
 * `oneWay` : les plateformes traversables arrêtent la chute.
 */
export function moveRect(geom: RoomGeom, r: Rect & { vx: number; vy: number }, oneWay: boolean): MoveResult {
  const res: MoveResult = { hitX: false, hitY: false, landed: false, ceiling: false };
  // Axe X, par petits pas pour ne jamais traverser une tuile.
  let remaining = r.vx;
  while (remaining !== 0) {
    const step = Math.abs(remaining) > 4 ? Math.sign(remaining) * 4 : remaining;
    const nx = r.x + step;
    if (rectHitsSolid(geom, { x: nx, y: r.y, w: r.w, h: r.h })) {
      // Colle au bord de la tuile.
      if (step > 0) r.x = Math.floor((nx + r.w) / TILE) * TILE - r.w - 0.001;
      else r.x = Math.floor(nx / TILE + 1) * TILE + 0.001;
      if (rectHitsSolid(geom, r)) r.x -= step; // sécurité
      r.vx = 0;
      res.hitX = true;
      break;
    }
    r.x = nx;
    remaining -= step;
  }
  // Axe Y.
  remaining = r.vy;
  while (remaining !== 0) {
    const step = Math.abs(remaining) > 4 ? Math.sign(remaining) * 4 : remaining;
    const ny = r.y + step;
    const box = { x: r.x, y: ny, w: r.w, h: r.h };
    let blocked = rectHitsSolid(geom, box);
    if (!blocked && step > 0 && oneWay) {
      const prevBottom = r.y + r.h;
      const newBottom = ny + r.h;
      const ty = Math.floor((newBottom - 0.001) / TILE);
      if (prevBottom <= ty * TILE + 0.01) {
        const x0 = Math.floor(r.x / TILE);
        const x1 = Math.floor((r.x + r.w - 0.001) / TILE);
        for (let tx = x0; tx <= x1; tx++) if (tileAt(geom, tx, ty) === T.OneWay) blocked = true;
      }
    }
    if (blocked) {
      if (step > 0) {
        r.y = Math.floor((ny + r.h) / TILE) * TILE - r.h - 0.001;
        res.landed = true;
      } else {
        r.y = Math.floor(ny / TILE + 1) * TILE + 0.001;
        res.ceiling = true;
      }
      if (rectHitsSolid(geom, r)) r.y -= step;
      r.vy = 0;
      res.hitY = true;
      break;
    }
    r.y = ny;
    remaining -= step;
  }
  return res;
}

/** Vrai si quelque chose porte le rectangle (sol ou plateforme). */
export function standing(geom: RoomGeom, r: Rect, oneWay: boolean): boolean {
  const y = r.y + r.h + 1;
  const ty = Math.floor(y / TILE);
  const x0 = Math.floor(r.x / TILE);
  const x1 = Math.floor((r.x + r.w - 0.001) / TILE);
  for (let tx = x0; tx <= x1; tx++) {
    if (solidAt(geom, tx, ty)) return true;
    if (oneWay && tileAt(geom, tx, ty) === T.OneWay && r.y + r.h <= ty * TILE + 0.5) return true;
  }
  return false;
}

export function overlap(a: Rect, b: Rect): boolean {
  return a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
}

export function circleRect(cx: number, cy: number, r: number, b: Rect): boolean {
  const nx = Math.max(b.x, Math.min(cx, b.x + b.w));
  const ny = Math.max(b.y, Math.min(cy, b.y + b.h));
  return (cx - nx) ** 2 + (cy - ny) ** 2 <= r * r;
}
