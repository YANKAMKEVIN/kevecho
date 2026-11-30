# Résonance (dépôt kevecho)

Metroidvania 2D dans le navigateur : **TypeScript strict + Vite + Canvas 2D**, sans framework ni dépendance d'exécution. Interface en DOM, musique et sons synthétisés en WebAudio. Publié sur GitHub Pages quand la CI de `main` est verte.

**Kevin décide du game design.** Ne pas changer la physique, l'équilibrage, les salles, les boss ni les textes du jeu sans son accord, sauf bug avéré (décrit dans le commit).

## Règles

1. Une tâche n'est finie que si `npm run ci` (types, lint, tests, build) et `npm run e2e` sont verts. Avant une fusion, la CI GitHub doit être verte.
2. **Aucun fichier TypeScript de plus de 400 lignes** (`tests/structure.test.ts` et ESLint `max-lines`, bloquants) : découper par responsabilité.
3. **La simulation (`src/sim/`) est pure et déterministe** : pas de DOM, de rendu ni d'interface (même test) ; le hasard passe par `core/rng.ts`. Une graine et les mêmes entrées redonnent la même partie.
4. **Changement voulu de gameplay ou de niveau** : réenregistrer la partie de référence (`npm run replay:record`) et le dire dans le commit. Sinon, un rejeu qui diverge est une régression.
5. **Sauvegarde** (`src/save/save.ts`) : tout changement de format incrémente `SAVE_VERSION`, ajoute une migration et un test. Un JSON corrompu ou un stockage bloqué ne doit jamais empêcher de jouer ; un échec d'écriture affiche le bandeau d'alerte.
6. **Pas d'allocation par image** dans la boucle (`main.ts`, `ui/controls.ts`, `ui/gamepad.ts`, rendu) : objets et tampons réutilisés. `Controls.read()` renvoie un tampon : le copier pour le garder.
7. **Menus** : clavier, manette et doigt. `ui/menunav.ts` gère flèches/croix, Tab (piégé dans le menu), Entrée/Espace/A, Échap/Retour arrière/B. Quand un menu a la main, aucune touche n'atteint le jeu ; à sa fermeture, ce qui reste enfoncé est ignoré jusqu'au relâchement. Tout nouvel écran ou bouton : un test dans `e2e/clavier-manette.spec.ts` (et `e2e/mobile.spec.ts` s'il est tactile, cibles ≥ 44 px).
8. Changement visuel voulu : `npx playwright test captures --update-snapshots`, relire les images de `e2e/captures.spec.ts-snapshots/` avant de les committer.
9. Machine partagée : port Playwright au hasard (`PW_PORT`), jamais de serveur réutilisé. Ne jamais désactiver ni sauter un test pour obtenir du vert. Commits petits, en français.

## Commandes

```bash
npm ci
npm run dev                  # jeu en local
npm run ci                   # types + lint + tests (bot compris) + build
npm run test:unit            # tests sans le bot (rapide)
npm run test:bot             # bot qui joue toute la partie + rejeu enregistré
npm run build && PW_PORT=5741 npm run e2e        # bout en bout, ordinateur + mobile
npx playwright test captures --update-snapshots  # régénérer les captures de référence
npm run replay:record        # réenregistrer la partie de référence (changement VOULU)
```

Chromium déjà installé ailleurs : `PW_CHROMIUM=/chemin/vers/chrome`. API de test dans la page : `window.__kev` (`state`, `start`, `press`, `teleport`, `grant`, `replay`, `loop`).

## Arborescence

```
src/main.ts    boucle à pas fixe, écrans, sauvegarde, audio, rendu
src/core/      constantes, entrées, RNG, types     src/world/    salles, tuiles, analyse de progression
src/sim/       simulation pure (1/60 s)            src/bot/      bot A* et rejeu
src/render/    Canvas 2D, HUD, affichage (dpr)     src/audio/    WebAudio
src/save/      sauvegarde versionnée               src/ui/       menus DOM, navigation, commandes, manette
tests/         Vitest                              e2e/          Playwright (ordinateur + Pixel 7)
```
