import type { InputFrame } from '../core/input';
import type { Mode } from '../core/types';

/**
 * Premier geste guidé (module pur, sans DOM) : au tout début d'une nouvelle partie,
 * une main fantôme désigne d'abord le joystick (marcher), puis le bouton Saut.
 * Une règle à la fois, apprise en jouant ; une fois les deux gestes faits, le
 * drapeau `tutorialDone` de la sauvegarde l'éteint pour de bon.
 */
export type GuideTarget = 'stick' | 'jump';

/** Gestes déjà faits pendant la partie en cours (remis à zéro à chaque lancement). */
export interface GuideProgress {
  moved: boolean;
  jumped: boolean;
}

export function newGuide(): GuideProgress {
  return { moved: false, jumped: false };
}

/** Consignes affichées à côté de la cible, au doigt ou au clavier. */
export const GUIDE_TEXT: Record<'touch' | 'keys', Record<GuideTarget, string>> = {
  touch: { stick: 'Glisse vers la droite pour marcher', jump: 'Touche Saut pour franchir les pointes' },
  keys: { stick: '← → pour marcher', jump: 'Espace pour sauter' },
};

/** Note les gestes de l'image : un pas à gauche ou à droite, un saut. */
export function noteGuide(p: GuideProgress, held: InputFrame): void {
  if (held.left || held.right) p.moved = true;
  if (held.jump) p.jumped = true;
}

export function guideFinished(p: GuideProgress): boolean {
  return p.moved && p.jumped;
}

/**
 * Ce qu'il faut désigner maintenant, ou rien : jamais par-dessus un menu, un
 * dialogue ou une bannière, ni une fois le premier geste fait.
 */
export function guideTarget(done: boolean, mode: Mode | null, menuOpen: boolean, p: GuideProgress): GuideTarget | null {
  if (done || mode !== 'play' || menuOpen || guideFinished(p)) return null;
  return p.moved ? 'jump' : 'stick';
}
