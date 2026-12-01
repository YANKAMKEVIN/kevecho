import type { Progress } from '../core/types';
import { completion } from '../save/save';
import { esc, formatTime } from './dom';
import { nextReward, performanceLine, victoryTitle } from './praise';

/**
 * Écran de fin : le titre de victoire, le récit, la performance, les chiffres,
 * puis ce qui reste à trouver, en dernier. Chaque élément porte son rang (`--i`)
 * et arrive 300 ms après le précédent ; le bouton, lui, répond tout de suite.
 */
export function endingHtml(p: Progress): string {
  let i = 0;
  const at = (): string => ` style="--i:${i++}"`;
  const row = (label: string, value: string): string => {
    const r = at();
    return `<span${r}>${label}</span><span${r}>${esc(value)}</span>`;
  };
  return `<div class="panel ending file">
    <p class="kicker" data-testid="surtitre"${at()}>${esc(victoryTitle(p))}</p>
    <h2${at()}>Le Grand Carillon chante</h2>
    <p${at()}>La Sourdine s'est tue. D'un bout à l'autre de Résonance, les cloches s'éveillent une à une, et la cité engloutie se souvient de sa voix.</p>
    <p class="feat" data-testid="exploit"${at()}>${esc(performanceLine(p))}</p>
    <div class="stats">
      ${row('Temps', formatTime(p.playFrames))}
      ${row('Complétion', `${completion(p)} %`)}
      ${row('Chutes', String(p.deaths))}
      ${row("Notes d'écho", String(p.notes))}
    </div>
    <p class="thanks"${at()}>Merci d'avoir joué à Résonance.</p>
    <p class="reward" data-testid="suite"${at()}>${esc(nextReward(p))}</p>
    <div class="menu" style="margin:10px auto 0"><button class="btn hero" data-a id="b-title">Retour au titre</button></div></div>`;
}
