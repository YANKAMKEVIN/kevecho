import { hasImg } from '../render/assets';

/** Petits outils HTML partagés par les écrans. */

export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function formatTime(frames: number): string {
  const s = Math.floor(frames / 60);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const sec = s % 60;
  return h > 0 ? `${h} h ${String(m).padStart(2, '0')}` : `${m} min ${String(sec).padStart(2, '0')}`;
}

export function imageUrl(name: string): string {
  return `${import.meta.env.BASE_URL}assets/img/${name}.webp`;
}

export const bg = (name: string): string => (hasImg(name) ? `background-image:url('${imageUrl(name)}')` : '');


/** Plein écran (bascule) ; sans effet là où il n'existe pas (iOS). */
export function toggleFullscreen(): void {
  try {
    if (document.fullscreenElement) void document.exitFullscreen();
    else void document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
  } catch {
    /* non pris en charge (iOS) */
  }
}
