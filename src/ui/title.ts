import { bg, esc } from './dom';

/** Nombre de cloches (gardiens) de la cité. */
const BELLS = 5;

/** Verbe du monde du jeu : on sonde la cité engloutie ; avec une partie, on reprend son écho. */
export const VERB_NEW = 'Sonder';
export const VERB_CONTINUE = "Reprendre l'écho";

/**
 * Écran titre, « écran de sonar » : la lunette (la peinture du titre en
 * phosphore, sous son réticule) et le pupitre (lettrage, relevé des cloches
 * rallumées de la dernière partie, contacts). L'onde part du centre de la lunette.
 */
export function titleHtml(version: string, canContinue: boolean, bellsLit: number): string {
  const bells = Array.from({ length: BELLS }, (_, i) => `<i${i < bellsLit ? ' class="on"' : ''}></i>`).join('');
  const hero = canContinue
    ? `<button class="btn hero" data-a id="b-continue" data-r="${bellsLit}/${BELLS}">${VERB_CONTINUE}</button>`
    : `<button class="btn hero" data-a id="b-play" data-r="ping">${VERB_NEW}</button>`;
  return `<div class="scope" aria-hidden="true"><div class="scope-img" style="${bg('titre')}"></div><div class="scope-grat"></div>
      <span class="scope-deg w">270</span><span class="scope-deg e">090</span><div class="scope-core" data-emit></div></div>
    <div class="console">
      <div class="con-head"><span><b>●</b> Échosondeur</span><span class="version">v${esc(version)}</span></div>
      <div class="con-body">
        <h1 class="logo-text">Résonance</h1>
        <p class="subtitle">Rallume les cloches de la cité engloutie</p>
        <p class="con-data"><span>Cloches</span><span class="bells" aria-hidden="true">${bells}</span><b>${bellsLit}/${BELLS}</b></p>
        <p class="hint">Clavier · manette · tactile</p>
      </div>
    </div>
    <div class="title-actions">
      ${hero}
      <div class="title-more">
        ${canContinue ? '<button class="btn ghost" data-a id="b-play">Emplacements</button>' : ''}
        <button class="btn ghost" data-a id="b-options">Options</button>
      </div>
    </div>`;
}
