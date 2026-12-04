import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { MARK } from '../src/render/marks';
import { type Deficiency, type Rgb, contrast, deltaE, hex, simulate } from './support/vision';

/** Tout l'habillage : le socle et les feuilles de src/skin/. */
const css = ['style.css', 'skin/phosphore.css', 'skin/titre.css', 'skin/menus.css', 'skin/jeu.css']
  .map((f) => readFileSync(new URL(`../src/${f}`, import.meta.url), 'utf8'))
  .join('\n');
const token = (name: string): Rgb => {
  const m = css.match(new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`));
  if (!m) throw new Error(`jeton introuvable : ${name}`);
  return hex(m[1] as string);
};
/** Couleur translucide posée sur un fond opaque (alpha composé). */
const over = (c: Rgb, a: number, bg: Rgb): Rgb => c.map((v, i) => Math.round(v * a + (bg[i] as number) * (1 - a))) as Rgb;

const GLASS = token('glass'); // verre du tube : fond de la page, des fenêtres et des boutons
const DEFICIENCIES: Deficiency[] = ['protanopie', 'deutéranopie', 'tritanopie'];

describe('palette : lisibilité (4,5:1 au moins)', () => {
  it('la planche : verre, phosphore ambre, phosphore éteint, givre', () => {
    expect([token('glass'), token('phos'), token('dim'), token('ice')]).toEqual([hex('#07090c'), hex('#ffb000'), hex('#3a2a00'), hex('#d8dee6')]);
  });

  it('les textes sur le verre, y compris sous le fond teinté d’un bouton', () => {
    const tinted = over(token('dim'), 0.4, GLASS);
    for (const bg of [GLASS, tinted]) {
      for (const fg of ['phos', 'ice', 'phos-rest', 'ice-dim']) {
        expect(contrast(token(fg), bg), `${fg} sur ${bg.join(',')}`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it('un bouton au repos (rémanence) reste lisible : phosphore à --rest sur le verre', () => {
    const rest = Number(css.match(/--rest:\s*([\d.]+)/)?.[1]);
    expect(rest).toBeGreaterThan(0.5);
    expect(rest).toBeLessThan(1);
    expect(contrast(over(token('phos'), rest, GLASS), GLASS)).toBeGreaterThanOrEqual(4.5);
  });

  it('la vidéo inverse (alerte de sauvegarde, bouton tactile enfoncé) : verre sur phosphore', () => {
    expect(contrast(GLASS, token('phos'))).toBeGreaterThanOrEqual(4.5);
  });

  it('pas de blanc pur en fond ni de noir pur en texte', () => {
    expect(css).not.toMatch(/--(ice|glass):\s*#(fff|ffffff|000|000000)\b/i);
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
