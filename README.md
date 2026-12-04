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

## Identité : l'écran de sonar (version 1.4)

L'interface est l'instrument avec lequel on écoute la cité : un échosondeur à phosphore ambre. Elle ne ressemble à aucun autre jeu de Kevin Creations.

- **Matière** : verre de tube cathodique (`#07090C`) balayé de trames, phosphore ambre (`#FFB000`), phosphore éteint (`#3A2A00`), givre (`#D8DEE6`). Les fenêtres sont des écrans à coins coupés, sans carte arrondie. Tout est dessiné en CSS et en Canvas, sans image.
- **Lettrage** : Share Tech Mono pour l'instrument (titres, boutons, relevés, HUD) ; Cormorant Garamond reste la voix des habitants (dialogues, récit de fin).
- **Bouton** : un « contact » verrouillé par quatre équerres, avec son plot en losange (creux au repos, plein quand il a la main).
- **Vocabulaire** : on ne « joue » pas, on **sonde** ; avec une partie en cours, on **reprend l'écho**.
- **Mouvement** : toutes les 5 s, une onde part de l'émetteur de l'écran (le centre de la lunette au titre, le plot de l'en-tête dans une fenêtre). Les boutons n'apparaissent que lorsqu'elle les touche, puis gardent une rémanence et se ravivent à chaque passage.
- **Accessibilité de l'onde** : un bouton est toujours dans la page, atteignable au clavier, à la manette et au doigt, même avant d'être éclairé (au plus 1,4 s). Au repos, sa rémanence garde un contraste de 5,6:1 ; celui qui a la main est à pleine lumière, cadre fermé ; avec `prefers-reduced-motion`, il n'y a pas d'onde et tout est affiché fixe. L'animation ne touche que `transform` et `opacity` ; les retards sont calculés une fois, au montage de l'écran (`src/ui/sonar.ts`).
- **Écran titre** : à gauche la lunette (la peinture du titre ramenée à la teinte du phosphore, sous son réticule), à droite le pupitre (lettrage, relevé des cloches rallumées de la dernière partie).
- **En jeu** : jauge de résonance en petite lunette, cloches de vie en phosphore, barre de gardien à crans, invites et nom des zones dans le lettrage de l'instrument ; commandes tactiles en verre opaque cerclé d'ambre.
- Habillage dans `src/skin/` (`phosphore.css`, `titre.css`, `menus.css`, `jeu.css`), vérifié par `tests/habillage.test.ts` et `tests/palette.test.ts`.

## Premiers pas (version 1.3)

- **Accueil à un seul gros bouton** (« Sonder », puis « Reprendre l'écho »), sous le pouce à 75 % de la hauteur ; Emplacements et Options passent en petits boutons discrets.
- **Un toucher avant de jouer.** Au tout début, une main fantôme désigne le joystick (« Glisse vers la droite pour marcher »), puis le bouton Saut, cible éclairée et reste de l'écran assombri. La main ne prend pas le doigt : on touche à travers elle. Une fois les deux gestes faits, le guidage ne revient plus (drapeau `tutorialDone` de la sauvegarde, version 3 ; une partie d'avant la 1.3 en est dispensée). Au clavier, la consigne s'écrit « ← → pour marcher », puis « Espace pour sauter ».
- **Fin de partie** : un titre de victoire qui change d'une partie à l'autre, une phrase qui nomme la performance (temps, chutes, exploration), puis ce qui reste à trouver pour atteindre 100 %, en dernier ; chaque ligne arrive 300 ms après la précédente (tout d'un coup en mouvement réduit) et « Retour au titre » répond tout de suite.
- **Chute expliquée** : sous « Le silence t'emporte », une ligne dit pourquoi (pointes ou eaux noires, gardien, ennemi le plus proche) ; la partie repart seule à la dernière cloche.
- **Jamais la couleur seule** : sur la carte, un gardien à vaincre est un losange plein, un gardien vaincu un losange creux et barré ; la jauge de résonance s'entoure d'un anneau quand le soin est possible.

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

Dans les menus : flèches (ou croix, stick) pour choisir, Tab reste dans le menu, Entrée, Espace ou A pour valider, Échap, Retour arrière ou B pour revenir ; gauche et droite règlent les curseurs et les choix (Contrôles tactiles, Qualité). Dans l'échoppe de Tintin, « Partir » est présélectionné et les flèches mènent aux articles.

## Appli Android

APK installable (Capacitor), plein écran et à l’horizontale, icône et écran de démarrage tirés de la cloche peinte du jeu. L’APK se télécharge depuis le téléphone : <https://github.com/yankamkevin/kevecho/releases/latest/download/kevecho.apk> (l’ouvrir, puis autoriser l’installation).

- Bouton retour, comme Échap ou B : dans un menu il recule (emplacements et options : écran précédent, carte et pause : la partie reprend, boutique : on part), en pleine exploration il ouvre la pause, sur l’écran de fin il revient au titre ; au titre, il quitte l’appli. Pendant un dialogue il ne fait rien : on ne rate pas l’histoire.
- Quand l’appli passe derrière, la partie est enregistrée, le son se coupe et la pause attend au retour.
- Tout est embarqué : l’appli marche hors ligne.

La CI (`.github/workflows/android.yml`) construit l’APK, le fait jouer au doigt sur un émulateur Android (`e2e/android.mjs` : options, nouvelle partie, saut, joystick, carte, pause, arrière-plan, paysage imposé) puis le publie dans les Releases à chaque fusion. Signature : secrets `ANDROID_KEYSTORE_BASE64` et `ANDROID_KEYSTORE_PASSWORD`, créés par `bash mobile/creer-cle.sh`.

## Appli iOS

Le même jeu existe en appli iPhone et iPad (Capacitor), construite et lancée sur un simulateur iPhone à chaque PR (`.github/workflows/ios.yml`, `e2e/ios.mjs`).

- **Usages d'iOS** : plein écran sans barre d'état, indicateur d'accueil discret (un premier glisser du bas ne quitte pas la partie par mégarde), interface hors de l'encoche et de la barre d'accueil (`env(safe-area-inset-*)`), pas de rebond de la page. Le **glisser depuis le bord gauche** fait ce que fait le bouton retour d'Android ; l'appli ne se ferme jamais d'elle-même (règle de l'App Store). En arrière-plan, la partie se met en pause.
- **Icône et démarrage** : `npm run mobile:icones-ios` (même source que l'icône Android).
- **Version** : `npm run mobile:ios` reprend la version de `package.json` (et le numéro de build, comme le versionCode d'Android).

```bash
npm run mobile:ios      # jeu construit -> ios/ (Mac avec Xcode pour la suite)
open ios/App/App.xcodeproj
```

**Ce qu'il reste à faire de ton côté (Kevin)** : sans compte Apple Developer (99 $ par an), l'appli n'est pas signée ; elle tourne sur le simulateur mais ne s'installe ni sur un vrai iPhone, ni sur TestFlight, ni sur l'App Store. Avec le compte, il faudra créer l'identifiant `dev.kevin.kevecho` dans App Store Connect et ajouter aux secrets du dépôt le certificat de distribution et une clé d'API App Store Connect ; la CI pourra alors publier sur TestFlight.

## Technique

- TypeScript strict, Vite, rendu Canvas 2D, aucune dépendance d'exécution.
- Simulation déterministe à pas fixe (60 Hz), état sérialisable, générateur pseudo-aléatoire à graine.
- Code découpé par domaine : `core` (constantes, entrées), `world` (salles, tuiles), `sim` (joueur, ennemis, boss, combat, interactions), `render` (décor, sprites, particules, interface en jeu), `audio`, `save`, `ui`, `bot`.
- Sauvegarde versionnée : enveloppe `{ v, savedAt, checksum, data }`, migrations, nettoyage des données, copie de secours automatique, 3 emplacements.
- Mobile : contrôles tactiles adaptés aux capacités acquises (une tape plus brève qu'une image compte quand même), vibrations, mise à l'échelle par recouvrement, devicePixelRatio plafonné à 2, pause automatique quand l'onglet est caché, seule la partie visible des tuiles est dessinée, boucle sans allocation par image, qualité automatique qui baisse la résolution si l'appareil peine, invitation à tourner l'écran.
- Les illustrations sont facultatives : chaque image manquante a un rendu procédural de repli. Les polices (Share Tech Mono, Cormorant Garamond, licence OFL) sont embarquées : le jeu s'affiche à l'identique hors ligne.
- Si le navigateur refuse d'enregistrer (stockage plein ou bloqué), un bandeau le dit tant que la sauvegarde échoue.

## Tests

```bash
npm ci
npm run typecheck   # TypeScript strict
npm run lint        # ESLint (src, tests, scripts, e2e)
npm test            # Vitest : monde, physique, collisions, combat, boss, passages, progression, sauvegarde, perf, rejeu, parcours complet
npm run test:unit   # la même chose sans le bot (rapide)
npm run test:bot    # le bot et le rejeu enregistré seuls
npm run build
npm run e2e         # Playwright : ordinateur et mobile (PW_PORT pour changer de port)
```

- **Parcours complet par le bot** : `tests/bot/playthrough.test.ts` lance un bot qui joue la partie entière avec de vraies entrées de manette (planification A* sur la simulation réelle, combat par anticipation) et vérifie qu'il atteint la fin, puis que rejouer ses entrées redonne exactement la même partie.
- **Rejeu enregistré** : `tests/bot/partie-complete.replay` contient les entrées d'une partie complète. Il est rejoué en moins d'une seconde dans Vitest, et dans le vrai bundle par Playwright jusqu'à l'écran de fin. Après un changement volontaire de gameplay ou de niveau, on le réenregistre avec `npm run replay:record`.
- **Analyse de progression** (`src/world/analysis`) : un modèle de déplacement à l'échelle des tuiles, borné par la vraie physique et volontairement généreux, vérifie que chaque capacité ouvre exactement la suite prévue, qu'aucun ordre de progression ne mène à une impasse et qu'aucune position atteignable n'est un piège sans retour. Il tient compte du rebond sur les ennemis : chaque type d'ennemi a une zone de présence tirée de son comportement (le sporelin, par exemple, ne bouge que si Lio passe à moins de 170 px). Le seul raccourci trouvé, prendre l'Agrippe avant le Gardien en attirant le sporelin du Gouffre des Spores dans les pics, est confirmé avec le vrai moteur dans `tests/pogo.test.ts`.
- **Cadence** : la simulation reste à 60 pas par seconde quelle que soit la fréquence de l'écran (30 et 120 Hz simulés) ; la mesure retire le temps abandonné quand le navigateur gèle, pour ne pas échouer sur une machine chargée.
- **Clavier et manette** (`e2e/clavier-manette.spec.ts`, manette simulée) : chaque menu se parcourt et se valide sans souris ; aucune touche de menu ne fait sauter Lio à la reprise.
- **Captures de référence** (`e2e/captures.spec.ts`) : 7 écrans sur ordinateur et sur mobile, comparés à chaque CI. Après un changement visuel voulu : `npx playwright test captures --update-snapshots`.
- **Grille du top 10 mobile** (`e2e/grille.spec.ts`, sur le Pixel 7) : bouton principal d'au moins 240 × 52 px centré entre 72 et 79 % de la hauteur (aussi sur un 640 × 360), un seul toucher avant de jouer, premier geste en moins de 10 s, main visible puis disparue pour de bon, toucher à travers la main, contrastes d'au moins 4,5:1, cibles d'au moins 44 px, fin en file et chute expliquée. Tests unitaires associés : `tests/guide.test.ts`, `tests/praise.test.ts`, `tests/palette.test.ts` (contrastes et daltonisme simulé, ΔE ≥ 10).
- **Structure** (`tests/structure.test.ts`) : aucun fichier de plus de 400 lignes, simulation sans DOM ni rendu.
- **Mesure de perf** (`e2e/perf.spec.ts`) : temps de calcul par image, images par seconde et 95e centile dans une salle peuplée, sans ralentissement puis processeur ralenti ×4. Les chiffres vont dans `test-results/perf-*.json`, dans le résumé du job CI et en artefact `perf`.

La CI (types, lint, tests, build ; bot dans un job à part ; e2e) bloque la publication si une étape échoue. Les tests de bout en bout ne sont jamais relancés automatiquement : un test qui ne passe qu'au second essai fait rougir la CI.

## À décider par Kevin

- **Raccourci du sporelin** (Gouffre des Spores) : en attirant le sporelin dans les pics et en rebondissant dessus, on peut prendre l'Agrippe avant le Gardien. Le garder comme astuce de joueur expérimenté, ou fermer le passage ?
- **Plateforme prolongée de la Clairière Bleue** (4 tuiles, ajoutée pour supprimer un piège sans retour sans Double saut) : à valider, c'est le seul changement de niveau fait sans toi.

## Licence

Code et contenus : © Kevin Yankam. Tous droits réservés.
