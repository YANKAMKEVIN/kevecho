import { describe, expect, it } from 'vitest';
import { PHYS, TILE } from '../src/core/constants';
import { run, setup, tap } from './helpers';

describe('physique de Lio', () => {
  it('se pose au sol au départ', () => {
    const g = setup();
    expect(g.player.onGround).toBe(true);
    expect(g.mode).toBe('play');
  });

  it('court à vitesse constante', () => {
    const g = setup();
    const x0 = g.player.x;
    run(g, 30, { right: true });
    const v = (g.player.x - x0) / 30;
    expect(v).toBeGreaterThan(PHYS.runSpeed * 0.8);
    expect(v).toBeLessThanOrEqual(PHYS.runSpeed + 0.01);
  });

  it('saut complet ≈ 4 à 5 tuiles, saut court nettement plus bas', () => {
    const full = setup();
    const y0 = full.player.y;
    let top = y0;
    for (let i = 0; i < 60; i++) {
      run(full, 1, { jump: true });
      top = Math.min(top, full.player.y);
    }
    const hFull = (y0 - top) / TILE;
    expect(hFull).toBeGreaterThan(4);
    expect(hFull).toBeLessThan(5.2);

    const short = setup();
    let topS = short.player.y;
    run(short, 3, { jump: true });
    for (let i = 0; i < 60; i++) {
      run(short, 1, {});
      topS = Math.min(topS, short.player.y);
    }
    expect((y0 - topS) / TILE).toBeLessThan(hFull * 0.6);
  });

  it('pas de ruée sans la relique de l\'Élan', () => {
    const g = setup();
    const x0 = g.player.x;
    tap(g, { dash: true }, 12);
    expect(Math.abs(g.player.x - x0)).toBeLessThan(2);
  });

  it('la ruée parcourt environ 4 tuiles', () => {
    const g = setup({ abilities: ['elan'] });
    const x0 = g.player.x;
    tap(g, { dash: true }, PHYS.dashFrames);
    const d = (g.player.x - x0) / TILE;
    expect(d).toBeGreaterThan(3);
    expect(d).toBeLessThan(4.5);
  });

  it('double saut seulement avec l\'Envol', () => {
    const climb = (abilities: ('envol')[]): number => {
      const g = setup({ abilities });
      const y0 = g.player.y;
      let top = y0;
      run(g, 18, { jump: true });
      run(g, 2, {});
      for (let i = 0; i < 40; i++) {
        run(g, 1, { jump: true });
        top = Math.min(top, g.player.y);
      }
      return (y0 - top) / TILE;
    };
    expect(climb([])).toBeLessThan(5.2);
    expect(climb(['envol'])).toBeGreaterThan(6);
  });

  it('le temps de grâce (coyote) permet de sauter juste après un bord', () => {
    // Bord du gouffre de la Forêt Fongique.
    const leaveEdge = (): ReturnType<typeof setup> => {
      const g = setup({ room: 'fon1', x: 3 * TILE, feet: 14 * TILE });
      for (let i = 0; i < 200 && g.player.onGround; i++) run(g, 1, { right: true });
      expect(g.player.onGround).toBe(false);
      return g;
    };
    const late = leaveEdge();
    run(late, 2, { right: true });
    run(late, 1, { right: true, jump: true });
    expect(late.player.vy).toBeLessThan(-5);
    const tooLate = leaveEdge();
    run(tooLate, PHYS.coyoteFrames - 1, { right: true });
    expect(tooLate.player.coyote).toBe(0);
    run(tooLate, 1, { right: true, jump: true });
    expect(tooLate.player.vy).toBeGreaterThan(0);
  });

  it('les entrées sont déterministes', () => {
    const script = (g: ReturnType<typeof setup>): void => {
      run(g, 20, { right: true });
      run(g, 15, { right: true, jump: true });
      run(g, 10, { attack: true });
      run(g, 40, { left: true });
    };
    const a = setup();
    const b = setup();
    script(a);
    script(b);
    expect(JSON.stringify(a)).toEqual(JSON.stringify(b));
  });
});
