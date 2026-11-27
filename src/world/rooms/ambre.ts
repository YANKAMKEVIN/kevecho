import { zoneRooms } from '../builder';

/** Sanctuaire (hub) et Galeries d'Ambre (ouest). */
export const SANCTUAIRE = zoneRooms('sanctuaire', [
  {
    id: 'sanct', name: 'Sanctuaire du Carillon', gx: 0, gy: 0, cw: 2, ch: 1, npcs: ['mere', 'tintin'],
    draw: (g) => {
      g.border().floor(14).open('L', 11, 13).open('R', 11, 13);
      g.rect(44, 0, 46, 0, 'G'); // porte du Beffroi
      g.rect(12, 14, 14, 16, 'C'); // Cristal Sourd vers les Aqueducs
      g.plat(38, 42, 10).plat(46, 50, 7).plat(42, 47, 3);
      g.rect(1, 1, 3, 4).rect(56, 1, 58, 4); // voûtes
      g.rect(24, 12, 26, 13); // autel du carillon
      g.set(5, 13, '@').set(8, 13, 'S').set(19, 13, 'N').set(33, 13, 'N');
    },
  },
]);

export const AMBRE = zoneRooms('ambre', [
  {
    id: 'amb1', name: 'Galerie des Lanternes', gx: -1, gy: 0, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('L', 11, 13).open('R', 11, 13);
      g.rect(9, 14, 11, 14, '.').rect(9, 15, 11, 15, '^'); // fosse à pics
      g.plat(3, 7, 10).plat(17, 21, 9);
      g.rect(1, 1, 29, 2).rect(13, 3, 15, 5);
      g.set(21, 13, 'r').set(5, 13, 'r').set(14, 7, 'b');
    },
  },
  {
    id: 'amb2', name: 'Puits des Mineurs', gx: -2, gy: 0, cw: 1, ch: 2,
    draw: (g) => {
      g.border().open('R', 11, 13).open('L', 27, 29);
      g.rect(14, 14, 29, 20); // corniche d'entrée
      g.floor(30).rect(20, 30, 22, 33, '.'); // puits vers la galerie basse
      g.plat(8, 12, 26).plat(2, 6, 22).plat(8, 12, 18);
      g.rect(1, 6, 4, 6).set(2, 5, 'H'); // fragment perché
      g.set(6, 10, 'b').set(20, 24, 'b').set(10, 29, 'r').set(26, 29, 'T');
    },
  },
  {
    id: 'amb3', name: 'Halte de la Cloche Rouillée', gx: -3, gy: 1, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(13).open('L', 10, 12).open('R', 10, 12);
      g.rect(1, 1, 29, 3).rect(9, 4, 21, 4);
      g.plat(22, 26, 9);
      g.set(15, 12, 'S');
    },
  },
  {
    id: 'ambB', name: "Cœur d'Ambre", gx: -5, gy: 1, cw: 2, ch: 1, boss: 'gardien',
    draw: (g) => {
      g.border().floor(13).open('R', 10, 12);
      g.rect(57, 10, 57, 12, 'L');
      g.plat(12, 17, 9).plat(40, 45, 9);
      g.set(20, 12, 'B');
    },
  },
  {
    id: 'amb4', name: 'Veine Profonde', gx: -2, gy: 2, cw: 2, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('T', 20, 22);
      g.plat(18, 24, 4).plat(26, 30, 8).plat(32, 36, 11);
      g.plat(40, 46, 10).set(43, 9, 'H');
      g.rect(5, 13, 9, 13, '^');
      g.rect(1, 1, 16, 3).rect(50, 1, 58, 5);
      g.set(40, 13, 'r').set(50, 13, 'r').set(30, 5, 'b').set(55, 13, 'T');
    },
  },
]);
