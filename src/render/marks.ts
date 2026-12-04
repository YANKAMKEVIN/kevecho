/**
 * Couleurs qui portent une information à l'écran (jauge, carte). Chacune va
 * avec une forme qui la double : la couleur seule ne dit jamais rien
 * (vérifié en daltonisme simulé dans tests/palette.test.ts).
 */
export const MARK = {
  /** Résonance suffisante pour se soigner (la jauge s'entoure alors d'un anneau). */
  resoReady: '#ffb000',
  resoLow: '#a06a00',
  /** Carte : cloche de repos (rond), gardien à vaincre (losange plein), gardien vaincu (losange creux barré). */
  bell: '#ffc46b',
  bossLive: '#ff5a5a',
  bossDone: '#8a8f98',
} as const;
