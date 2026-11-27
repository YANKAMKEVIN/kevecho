import { zoneRooms } from '../builder';

/** Aqueducs Noyés (sous le Sanctuaire) : relique de l'Envol, Léviathan des Vannes. */
export const AQUEDUC = zoneRooms('aqueduc', [
  {
    id: 'aq1', name: 'Bassin du Puits', gx: 0, gy: 1, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('T', 12, 14);
      g.rect(24, 14, 26, 16, '.'); // descente vers la grande galerie
      g.rect(3, 14, 7, 14, '~');
      g.plat(10, 15, 11).plat(16, 21, 7).plat(9, 15, 3);
      g.rect(23, 1, 28, 4);
      g.set(20, 9, 'm').set(10, 13, 'c');
    },
  },
  {
    id: 'aq2', name: 'Grande Galerie des Vannes', gx: 0, gy: 2, cw: 2, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('T', 24, 26);
      g.rect(4, 14, 8, 16, 'K'); // sol fissuré : il faut le Plongeon
      g.rect(40, 14, 42, 16, '.'); // vers la halte des eaux
      g.plat(21, 26, 11).plat(27, 32, 7).plat(21, 27, 3);
      g.rect(46, 14, 51, 14, '~');
      g.rect(54, 7, 58, 7).set(56, 6, 'H'); // fragment : double saut
      g.rect(1, 1, 18, 3).rect(33, 1, 50, 2);
      g.set(15, 13, 'c').set(35, 8, 'm').set(55, 13, 'c').set(12, 6, 'm');
    },
  },
  {
    id: 'aq3', name: 'Halte des Eaux Claires', gx: 1, gy: 3, cw: 1, ch: 1, relic: 'envol',
    draw: (g) => {
      g.border().floor(13).open('T', 10, 12).open('R', 10, 12);
      g.plat(7, 12, 10).plat(15, 20, 7).plat(8, 14, 3);
      g.rect(22, 11, 26, 12).set(24, 10, 'R');
      g.set(4, 12, 'S');
    },
  },
  {
    id: 'aq4', name: 'Écluse Haute', gx: 2, gy: 3, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(13).open('L', 10, 12).open('R', 4, 6);
      g.rect(22, 7, 29, 8); // corniche de sortie : il faut l'Envol
      g.rect(12, 13, 15, 13, '~');
      g.rect(1, 1, 10, 2);
      g.set(8, 7, 'm').set(19, 12, 'c');
    },
  },
  {
    id: 'aqB', name: 'Bassin du Léviathan', gx: 3, gy: 3, cw: 2, ch: 1, boss: 'leviathan',
    draw: (g) => {
      g.border().floor(14).open('L', 4, 6);
      g.rect(0, 7, 6, 8); // corniche d'arrivée
      g.rect(2, 4, 2, 6, 'L');
      g.rect(1, 14, 8, 14, '~').rect(51, 14, 58, 14, '~');
      g.plat(15, 20, 10).plat(38, 43, 10).plat(26, 33, 7);
      g.set(30, 13, 'B');
    },
  },
]);
