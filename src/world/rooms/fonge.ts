import { zoneRooms } from '../builder';

/** Forêt Fongique (est) : porte d'Élan, relique de l'Agrippe, Reine Mycélienne. */
export const FONGE = zoneRooms('fonge', [
  {
    id: 'fon1', name: 'Gouffre des Spores', gx: 2, gy: 0, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('L', 11, 13).open('R', 11, 13);
      g.rect(7, 14, 13, 15, '.').rect(7, 15, 13, 15, '^'); // gouffre : il faut l'Élan
      g.rect(1, 1, 29, 3).rect(8, 4, 12, 7);
      g.plat(19, 23, 10);
      g.set(23, 13, 's');
    },
  },
  {
    id: 'fon2', name: 'Racines Suspendues', gx: 3, gy: 0, cw: 1, ch: 2,
    draw: (g) => {
      g.border().open('L', 11, 13).open('R', 27, 29);
      g.rect(0, 14, 11, 15); // corniche d'entrée
      g.open('L', 11, 13);
      g.floor(30).rect(13, 30, 15, 33, '.');
      g.plat(12, 17, 18).plat(18, 28, 22).plat(12, 17, 26);
      g.rect(24, 9, 24, 19).rect(23, 9, 23, 9).set(24, 8, 'H'); // fragment : saut mural
      g.set(20, 8, 'l').set(6, 29, 's').set(22, 29, 's');
    },
  },
  {
    id: 'fonS', name: 'Clairière Bleue', gx: 3, gy: 2, cw: 1, ch: 1,
    draw: (g) => {
      g.border().floor(14).open('T', 13, 15);
      // La plateforme du milieu déborde sous l'ouverture : sans elle, la clairière
      // (et sa cloche de repos) était un piège sans retour avant le Double saut.
      g.plat(12, 17, 10).plat(15, 24, 6).plat(13, 18, 2);
      g.rect(24, 10, 28, 13);
      g.set(6, 13, 'S');
    },
  },
  {
    id: 'fon3', name: "Autel de l'Agrippe", gx: 4, gy: 1, cw: 1, ch: 1, relic: 'agrippe',
    draw: (g) => {
      g.border().floor(13).open('L', 10, 12).open('R', 10, 12);
      g.rect(1, 1, 29, 2).rect(19, 11, 23, 12);
      g.plat(5, 10, 8).plat(25, 28, 7);
      g.set(21, 10, 'R').set(9, 12, 's').set(15, 6, 'l');
    },
  },
  {
    id: 'fon4', name: 'Cheminée de Mycélium', gx: 5, gy: 0, cw: 1, ch: 2,
    draw: (g) => {
      g.rect(0, 0, 29, 33); // roche pleine, on creuse
      g.rect(0, 27, 12, 29, '.'); // couloir d'entrée (bas gauche)
      g.rect(13, 1, 17, 29, '.'); // cheminée : saut mural obligatoire
      g.rect(18, 11, 29, 13, '.'); // sortie haute
      g.set(15, 6, 'l');
    },
  },
  {
    id: 'fonB', name: 'Trône des Spores', gx: 6, gy: 0, cw: 2, ch: 1, boss: 'reine',
    draw: (g) => {
      g.border().floor(14).open('L', 11, 13);
      g.rect(1, 11, 1, 13, 'L');
      g.plat(15, 20, 10).plat(38, 43, 10);
      g.set(40, 13, 'B');
    },
  },
]);
