import { TILE } from '../core/constants';

/** Rectangle de tuiles visibles (bornes incluses), avec une marge pour les secousses. */
export interface TileRange { x0: number; x1: number; y0: number; y1: number }

/**
 * Tuiles à dessiner pour une caméra donnée : tout ce qui sort de l'écran est
 * ignoré (culling), quelle que soit la taille de la salle.
 */
export function visibleTileRange(camX: number, camY: number, viewW: number, viewH: number, roomW: number, roomH: number, margin = 1, out: TileRange = { x0: 0, x1: 0, y0: 0, y1: 0 }): TileRange {
  out.x0 = Math.max(0, Math.floor(camX / TILE) - margin);
  out.x1 = Math.min(roomW - 1, Math.ceil((camX + viewW) / TILE) + margin);
  out.y0 = Math.max(0, Math.floor(camY / TILE) - margin);
  out.y1 = Math.min(roomH - 1, Math.ceil((camY + viewH) / TILE) + margin);
  return out;
}

/** Budget mémoire de la couche de tuiles pré-rendue (pixels), sûr pour les mobiles. */
export const MAX_LAYER_PIXELS = 4_000_000;

/**
 * Résolution de la couche de tuiles : celle de l'écran (plafonnée à ×3),
 * réduite par la qualité, puis bornée pour que la plus grande salle tienne
 * dans le budget mémoire.
 */
export function layerScale(screenScale: number, quality: number, roomPxW: number, roomPxH: number, maxPixels = MAX_LAYER_PIXELS): number {
  const wanted = Math.min(screenScale, 3) * quality;
  const cap = Math.sqrt(maxPixels / Math.max(1, roomPxW * roomPxH));
  return Math.max(0.25, Math.min(wanted, cap));
}
