import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARK } from '../src/render/marks';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

const css = readFileSync(new URL('../src/style.css', import.meta.url), 'utf8');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1] as string);
};
/** Couleur translucide posée sur un fond opaque (alpha composé). */
const over = (c: Rgb, a: number, bg: Rgb): Rgb => c.map((v, i) => Math.round(v * a + (bg[i] as number) * (1 - a))) as Rgb;

const PAGE: Rgb = [5, 6, 12]; // #05060c, fond de la page
const PANEL = over([14, 16, 34], 0.92, [70, 60, 110]); // --panel posé sur un décor assez clair (pire cas raisonnable)
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('les textes clairs sur la nuit et sur les panneaux', () => {
    for (const bg of [PAGE, token('night'), PANEL]) {
      for (const fg of ['cream', 'gold', 'amber', 'teal', 'mute']) {
        expect(contrast(token(fg), bg), `${fg} sur ${bg.join(',')}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('le texte nuit sur le bouton d’action doré, du haut au bas du dégradé', () => {
    for (const bg of [hex('#ffe7a6'), token('gold'), token('amber')]) expect(contrast(token('night'), bg)).toBeGreaterThanOrEqual(4.5);
  });

  it('pas de blanc pur en fond ni de noir pur en texte', () => {
    expect(css).not.toMatch(/--(cream|night):\s*#(fff|ffffff|000|000000)\b/i);
  });
});

describe('palette : daltonisme (ΔE ≥ 10)', () => {
  const pairs: [string, string, string][] = [
    ['soin possible / pas encore', MARK.resoReady, MARK.resoLow],
    ['cloche de repos / gardien à vaincre', MARK.bell, MARK.bossLive],
    ['gardien à vaincre / vaincu', MARK.bossLive, MARK.bossDone],
  ];
  for (const [what, a, b] of pairs) {
    it(what, () => {
      for (const d of DEFICIENCIES) expect(deltaE(simulate(hex(a), d), simulate(hex(b), d)), `${what} en ${d}`).toBeGreaterThanOrEqual(10);
    });
  }

  it('aucune information portée par la seule couleur : forme en plus sur la carte et la jauge', () => {
    const hud = readFileSync(new URL('../src/render/hud.ts', import.meta.url), 'utf8');
    expect(hud).toContain('creux et barré');
    expect(hud).toContain('un anneau en plus de la teinte');
    const ending = readFileSync(new URL('../src/ui/ending.ts', import.meta.url), 'utf8');
    expect(ending).toContain('class="reward"');
    expect(css).toMatch(/\.reward::before \{ content: '✦ '/);
  });
});
