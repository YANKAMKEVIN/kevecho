import { describe, expect, it } from 'vitest';
import { emptyInput, input } from '../src/core/input';
import { GUIDE_TEXT, guideFinished, guideTarget, newGuide, noteGuide } from '../src/ui/guide';

describe('premier geste guidé', () => {
  it('désigne le joystick, puis Saut, puis plus rien', () => {
    const p = newGuide();
    expect(guideTarget(false, 'play', false, p)).toBe('stick');
    noteGuide(p, emptyInput());
    expect(guideTarget(false, 'play', false, p)).toBe('stick');
    noteGuide(p, input({ right: true }));
    expect(guideTarget(false, 'play', false, p)).toBe('jump');
    expect(guideFinished(p)).toBe(false);
    noteGuide(p, input({ jump: true }));
    expect(guideFinished(p)).toBe(true);
    expect(guideTarget(false, 'play', false, p)).toBeNull();
  });

  it('un saut fait avant de marcher compte : il ne reste que la marche', () => {
    const p = newGuide();
    noteGuide(p, input({ jump: true }));
    expect(guideTarget(false, 'play', false, p)).toBe('stick');
    noteGuide(p, input({ left: true }));
    expect(guideFinished(p)).toBe(true);
  });

  it('ne revient jamais une fois le drapeau de la sauvegarde posé', () => {
    expect(guideTarget(true, 'play', false, newGuide())).toBeNull();
  });

  it('se tait sous un menu, un dialogue, une bannière, la boutique, la chute et la fin', () => {
    const p = newGuide();
    expect(guideTarget(false, 'play', true, p)).toBeNull();
    for (const m of ['dialog', 'banner', 'shop', 'dead', 'ending'] as const) expect(guideTarget(false, m, false, p)).toBeNull();
    expect(guideTarget(false, null, false, p)).toBeNull();
  });

  it('a une consigne courte pour chaque cible, au doigt comme au clavier', () => {
    for (const mode of ['touch', 'keys'] as const) {
      for (const t of ['stick', 'jump'] as const) {
        expect(GUIDE_TEXT[mode][t].length).toBeGreaterThan(5);
        expect(GUIDE_TEXT[mode][t].length).toBeLessThanOrEqual(40);
      }
    }
  });
});
