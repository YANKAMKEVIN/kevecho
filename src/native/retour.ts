/** Bouton retour d'Android : ce qu'il fait selon l'écran (logique pure, testée). */
export type ActionRetour = 'quitter' | 'menu' | 'pause' | 'titre' | 'rien';

export interface EtatRetour {
  /** Menu qui a la main ('title', 'slots', 'options', 'pause', 'map', 'shop', 'ending', 'loading'), 'none' en jeu. */
  menu: string;
  /** Mode de la partie en cours ('play', 'dialog', 'banner', 'dead'…), null sans partie. */
  mode: string | null;
}

/**
 * Titre : l'appli se ferme. Un menu recule comme avec Échap ou B (emplacements et options : écran
 * précédent, pause et carte : la partie reprend, boutique : on part). Fin du jeu : retour au titre.
 * En pleine exploration : la pause. Dialogue, bannière ou chute : rien (on ne rate pas l'histoire).
 */
export function actionRetour(e: EtatRetour): ActionRetour {
  if (e.menu === 'title') return 'quitter';
  if (e.menu === 'loading') return 'rien';
  if (e.menu === 'ending') return 'titre';
  if (e.menu !== 'none') return 'menu';
  if (e.mode === null) return 'quitter';
  return e.mode === 'play' ? 'pause' : 'rien';
}
