import { zoneRooms } from '../builder';

/** Fonderie des Cloches (sous les Aqueducs) et Beffroi Céleste (au-dessus du Sanctuaire). */
export const FONDERIE = zoneRooms('fonderie', [
  {
    id: 'fd1', name: 'Gueule de la Fonderie', gx: 0, gy: 3, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('T', 4, 8);
      g.rect(20, 14, 22, 16, '.');
      g.plat(3, 8, 11).plat(9, 14, 7).plat(2, 9, 3);
      g.rect(24, 1, 28, 6).rect(15, 1, 22, 2);
      g.set(26, 13, 'a').set(15, 13, 'g');
    },
  },
  {
    id: 'fd2', name: 'Halle des Coulées', gx: 0, gy: 4, cw: 2, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('T', 20, 22).open('R', 11, 13);
      g.plat(18, 24, 3).plat(25, 30, 7).plat(17, 23, 11);
      g.rect(8, 14, 11, 14, '~').rect(33, 14, 36, 14, '~').rect(47, 14, 49, 14, '~');
      g.plat(38, 42, 7).set(40, 6, 'H'); // fragment : double saut
      g.rect(1, 1, 14, 3).rect(44, 1, 58, 3);
      g.set(15, 13, 'g').set(28, 13, 'a').set(44, 13, 'g').set(54, 13, 'a').set(4, 13, 'T');
    },
  },
  {
    id: 'fd3', name: 'Refuge du Fondeur', gx: 2, gy: 4, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('L', 11, 13).open('R', 11, 13);
      g.rect(1, 1, 29, 4).rect(18, 5, 24, 6);
      g.plat(5, 9, 10);
      g.set(10, 13, 'S');
    },
  },
  {
    id: 'fdB', name: 'Grand Creuset', gx: 3, gy: 4, cw: 2, ch: 1, boss: 'fondeur',
    draw: (g) => {
      g.border().floor(14).open('L', 11, 13);
      g.rect(1, 11, 1, 13, 'L');
      g.plat(14, 19, 10).plat(40, 45, 10);
      g.set(40, 13, 'B');
    },
  },
]);

export const BEFFROI = zoneRooms('beffroi', [
  {
    id: 'bef1', name: 'Pied du Beffroi', gx: 1, gy: -1, cw: 1, ch: 1,
    draw: (g) => {
      g.border().open('B', 14, 16).open('T', 20, 22);
      g.plat(11, 19, 13).plat(2, 6, 7).plat(12, 19, 3);
      g.rect(1, 14, 12, 15).rect(18, 14, 28, 15);
      g.rect(25, 1, 28, 9);
      g.set(24, 11, 'w');
    },
  },
  {
    id: 'bef2', name: 'Escalier des Nuées', gx: 1, gy: -3, cw: 1, ch: 2,
    draw: (g) => {
      g.border().open('B', 20, 22).open('T', 4, 6);
      g.plat(18, 25, 30); // arrivée
      g.plat(10, 16, 24); // double saut
      g.rect(1, 24, 9, 25); // corniche derrière les cristaux
      g.rect(9, 21, 9, 23, 'C');
      g.rect(6, 11, 6, 20); // cheminée de saut mural (colonnes 1 à 5)
      g.plat(7, 14, 10).plat(22, 28, 10); // gouffre : Élan
      g.plat(14, 20, 4).plat(2, 8, 6); // dernier palier sous la trappe du sommet
      g.rect(10, 26, 17, 26, '^').rect(10, 27, 17, 33);
      g.set(20, 15, 'w').set(12, 6, 'x');
    },
  },
  {
    id: 'befB', name: 'Sommet du Silence', gx: 0, gy: -4, cw: 2, ch: 1, boss: 'sourdine',
    draw: (g) => {
      g.border().floor(14).open('B', 34, 36);
      g.rect(34, 14, 36, 15, '.').rect(34, 14, 36, 14, 'L');
      g.plat(8, 14, 10).plat(46, 52, 10);
      g.set(30, 6, 'B').set(30, 12, 'E');
    },
  },
]);
