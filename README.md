# Résonance

Metroidvania 2D original, peint à la main, jouable dans le navigateur sur ordinateur et sur mobile.

Lio, petite sonneuse de cloches, descend dans Résonance, une cité engloutie sous la montagne. La Sourdine a fait taire le Grand Carillon. Il faut traverser six régions, retrouver cinq reliques et vaincre cinq gardiens pour que les cloches chantent de nouveau.

**Jouer : https://yankamkevin.github.io/kevecho/**

## Le jeu

- 24 salles réparties en 6 régions : Sanctuaire du Carillon, Galeries d'Ambre, Forêt Fongique, Aqueducs Noyés, Fonderie des Cloches, Beffroi Céleste.
- 5 capacités qui ouvrent la carte : Ruée (Élan), Saut mural (Agrippe), Écho (brise les Cristaux Sourds), Double saut (Envol), Plongeon (fracasse le sol fissuré).
- 5 boss avec phases et attaques annoncées : le Gardien d'Ambre, la Reine Mycélienne, le Léviathan des Vannes, le Maître-Fondeur, la Sourdine.
- 10 types d'ennemis, cloches de repos (sauvegarde et soin), boutique de Tintin, fragments de vitalité, coffres, carte de Résonance.
- Musique et effets générés en direct (cloches FM, WebAudio), une ambiance par région.

## Commandes

| Action | Clavier | Manette | Tactile |
| --- | --- | --- | --- |
| Se déplacer | ← → ou Q D (A D) | Stick / croix | Joystick |
| Sauter | Espace, K | A | Saut |
| Frapper (↑ ↓ pour viser) | J, X | X | Frappe |
| Ruée | Maj, L, C | B, RB, RT | Ruée |
| Écho | E, I | Y | Écho |
| Soin | R, H | LB, LT | Soin |
| Sonner une cloche, parler | ↑, Z, W | Haut | Joystick vers le haut |
| Carte | M, Tab | Select | Carte |
| Pause | Échap, P | Start | ❚❚ |

## Technique

- TypeScript strict, Vite, rendu Canvas 2D, aucune dépendance d'exécution.
- Simulation déterministe à pas fixe (60 Hz), état sérialisable, générateur pseudo-aléatoire à graine.
- Code découpé par domaine : `core` (constantes, entrées), `world` (salles, tuiles), `sim` (joueur, ennemis, boss, combat, interactions), `render` (décor, sprites, particules, interface en jeu), `audio`, `save`, `ui`, `bot`.
- Sauvegarde versionnée : enveloppe `{ v, savedAt, checksum, data }`, migrations, nettoyage des données, copie de secours automatique, 3 emplacements.
- Mobile : contrôles tactiles adaptés aux capacités acquises, vibrations, mise à l'échelle par recouvrement, qualité automatique qui baisse la résolution si l'appareil peine, invitation à tourner l'écran.
- Les illustrations sont facultatives : chaque image manquante a un rendu procédural de repli.

## Tests

```bash
npm ci
npm run typecheck   # TypeScript strict
npm run lint        # ESLint
npm test            # Vitest : monde, physique, combat, boss, passages, sauvegarde, réglages, parcours complet
npm run build
npm run e2e         # Playwright : ordinateur et mobile
```

Le test `tests/bot/playthrough.test.ts` lance un bot qui joue la partie entière avec de vraies entrées de manette (planification A* sur la simulation réelle, combat par anticipation) et vérifie qu'il atteint la fin. La CI bloque la publication si une étape échoue.

## Licence

Code et contenus : © Kevin Yankam. Tous droits réservés.
