import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { PING_SECONDS, pingDelay, pingReach } from '../src/ui/sonar';
import { VERB_CONTINUE, VERB_NEW, titleHtml } from '../src/ui/title';

const src = (f: string): string => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8');
const SKIN = ['skin/phosphore.css', 'skin/titre.css', 'skin/menus.css', 'skin/jeu.css'];
const css = ['style.css', 'fonts.css', ...SKIN].map(src).join('\n');
/** Déclarations d'une règle CSS (première occurrence du sélecteur exact). */
const rule = (sel: string): string => {
  const i = css.indexOf(`\n${sel} {`);
  if (i < 0) throw new Error(`règle introuvable : ${sel}`);
  return css.slice(i, css.indexOf('}', i));
};

describe('habillage « écran de sonar » : l’onde', () => {
  it('le retard d’un bouton est proportionnel à sa distance à l’émetteur', () => {
    expect(pingDelay(0, 500)).toBe(0);
    expect(pingDelay(250, 500)).toBeCloseTo(PING_SECONDS / 2);
    expect(pingDelay(500, 500)).toBeCloseTo(PING_SECONDS);
    expect(pingDelay(100, 500)).toBeLessThan(pingDelay(300, 500));
  });

  it('jamais de retard négatif, infini ou plus long que la traversée de l’écran', () => {
    for (const [d, r] of [[900, 500], [10, 0], [-5, 500], [NaN, 500], [10, NaN]] as const) {
      const v = pingDelay(d, r);
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(PING_SECONDS);
    }
    // Un bouton n'attend jamais plus de 1,5 s pour apparaître.
    expect(PING_SECONDS).toBeLessThanOrEqual(1.5);
  });

  it('la portée va jusqu’au coin le plus éloigné', () => {
    expect(pingReach(0, 0, 300, 400)).toBeCloseTo(500);
    expect(pingReach(150, 200, 300, 400)).toBeCloseTo(250);
    expect(pingReach(300, 400, 300, 400)).toBeCloseTo(500);
  });

  it('l’onde et l’écho n’animent que transform et opacity', () => {
    for (const name of ['ping', 'echo', 'echo-in']) {
      const i = css.indexOf(`@keyframes ${name} {`);
      expect(i, name).toBeGreaterThan(-1);
      const body = css.slice(i, css.indexOf('\n', i));
      const props = [...body.matchAll(/([a-z-]+)\s*:/g)].map((m) => m[1]);
      expect(props.every((p) => p === 'transform' || p === 'opacity'), `${name} : ${props.join(', ')}`).toBe(true);
    }
  });

  it('accessibilité : celui qui a la main est à pleine lumière, et tout est fixe en mouvement réduit', () => {
    expect(css).toMatch(/\.echo:hover, \.echo:focus, \.echo:focus-within, \.echo\.sel \{ animation: none; opacity: 1; \}/);
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce) {\n  .ping-wave'));
    expect(reduced).toMatch(/\.ping-wave \{ display: none; \}/);
    expect(reduced).toMatch(/\.echo, \.echo\.warm \{ animation: none; opacity: 1; \}/);
  });
});

describe('habillage : vocabulaire et écran titre', () => {
  it('on « sonde » la cité ; avec une partie, on « reprend l’écho »', () => {
    const fresh = titleHtml('1.0.0', false, 0);
    expect(fresh).toContain(`id="b-play" data-r="ping">${VERB_NEW}</button>`);
    expect(VERB_NEW).toBe('Sonder');
    expect(fresh).not.toMatch(/Jouer|Nouvelle partie|Continuer/);
    const saved = titleHtml('1.0.0', true, 2);
    expect(saved).toContain(`>${VERB_CONTINUE}</button>`);
    expect(saved).toContain('id="b-play">Emplacements</button>');
    expect(saved).not.toMatch(/Jouer|Nouvelle partie|Continuer/);
  });

  it('un seul bouton principal, et le relevé des cloches rallumées', () => {
    for (const html of [titleHtml('1.0.0', false, 0), titleHtml('1.0.0', true, 3)]) expect(html.match(/class="btn hero"/g)).toHaveLength(1);
    const saved = titleHtml('1.0.0', true, 3);
    expect(saved.match(/<i class="on"><\/i>/g)).toHaveLength(3);
    expect(saved.match(/<i><\/i>/g)).toHaveLength(2);
    expect(saved).toContain('<b>3/5</b>');
  });

  it('la version est échappée', () => {
    expect(titleHtml('<b>', false, 0)).not.toContain('v<b>');
  });
});

describe('habillage : lettrage, matière et composants interdits', () => {
  it('Share Tech Mono est embarquée avec sa licence, sans appel à un CDN', () => {
    expect(existsSync(new URL('../src/fonts/share-tech-mono-latin-400-normal.woff2', import.meta.url))).toBe(true);
    expect(src('fonts/OFL-Share-Tech-Mono.txt')).toContain('SIL Open Font License');
    expect(css).toContain("font-family: 'Share Tech Mono'");
    expect(css).toMatch(/--mono: 'Share Tech Mono'/);
    expect(css).not.toMatch(/https?:\/\//);
    expect(src('../index.html')).not.toMatch(/fonts\.googleapis|fonts\.gstatic/);
    // L'ancien lettrage (Cinzel) a disparu des feuilles, du HUD et des polices.
    expect(readdirSync(new URL('../src/fonts/', import.meta.url)).some((f) => f.includes('cinzel'))).toBe(false);
    for (const f of ['render/hud.ts', 'render/props.ts']) expect(src(f)).not.toContain('Cinzel');
    expect(css).not.toContain('Cinzel');
  });

  it('le bouton est un contact à équerres : ni pastille arrondie, ni dégradé doré, ni liseré', () => {
    const btn = rule('.btn');
    expect(btn).toMatch(/border-radius: 0/);
    expect(btn).toMatch(/border: 0/);
    expect(btn).toMatch(/min-height: 48px/);
    const hero = rule('.btn.hero');
    expect(hero).not.toMatch(/gradient|border-radius/);
    expect(hero).toMatch(/min-height: 56px/);
    expect(css).not.toMatch(/border-radius: 999px/);
  });

  it('les fenêtres sont des écrans à coins coupés, pas des cartes arrondies', () => {
    const panel = rule('.panel');
    expect(panel).toMatch(/border-radius: 0/);
    expect(panel).toMatch(/clip-path: polygon/);
    expect(rule('.coach-label')).toMatch(/border-radius: 0/);
  });

  it('aucun filtre coûteux : ni flou, ni ombre portée filtrée', () => {
    expect(css).not.toMatch(/backdrop-filter|filter:\s*(blur|drop-shadow)/);
  });

  it('texte de 12 px au moins dans tout l’habillage', () => {
    const sizes = [...css.matchAll(/font-size:\s*(?:clamp\()?(\d+(?:\.\d+)?)px/g)].map((m) => Number(m[1]));
    expect(sizes.length).toBeGreaterThan(20);
    expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
  });
});
