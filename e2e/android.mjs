/**
 * Parcours complet de l'appli Android de Résonance sur un vrai Android (émulateur de la CI ou
 * téléphone branché en USB) : installation, démarrage, images peintes, pont natif, options au doigt,
 * nouvelle partie, saut et joystick tactiles, carte, bouton retour (options, carte, pause, titre),
 * arrière-plan (partie enregistrée, pause au retour), paysage imposé, cadence d'images, puis sortie.
 *
 * Lancer : npm run mobile:test -- [chemin/vers/app.apk]
 * (APK de debug par défaut : il autorise l'inspection de la WebView par adb)
 */
import { spawn } from 'node:child_process';
import { createWriteStream, mkdirSync, readFileSync } from 'node:fs';
import { back, check, diag, finish, homeAndBack, inForeground, launch, measureFps, MIN_FPS, rotate, screenPoint, sh, shot, sleep, tapOn, until, VERSION } from './android-kit.mjs';

const APK = process.argv[2] || 'android/app/build/outputs/apk/debug/app-debug.apk';
const joueur = (page) => page.evaluate(() => { const p = window.__kev.state().player; return { x: p.x, y: p.y }; });

// Prédicats exécutés dans la page : ils ne dépendent que de leur argument.
/** Menu `nom` à l'écran ('none' : la partie, sans menu). */
const menu = (nom) => window.__kev.ui() === nom;

/** Toucher, puis attente du résultat ; sur l'émulateur lent un toucher se perd parfois : on réessaie. */
async function toucherVers(page, sel, libelle, fn, arg = null) {
  for (let essai = 1; essai <= 3; essai++) {
    if (await page.evaluate((s) => !!document.querySelector(s), sel)) await tapOn(page, sel);
    if (await page.waitForFunction(fn, arg, { timeout: 8000 }).then(() => true, () => false)) return check(true, libelle);
    console.log(`      essai ${essai} : ${libelle} pas encore là`);
  }
  await diag(libelle);
  return check(false, libelle);
}

/** Bouton retour, puis attente de l'état attendu. */
async function retourVers(page, libelle, fn, arg = null) {
  await back();
  if (await until(page, libelle, fn, 8000, arg)) check(true, libelle);
  else await diag(libelle);
}

// Journal d'Android en continu dans un fichier : il reste lisible même si l'émulateur s'arrête net.
mkdirSync('e2e/out', { recursive: true });
const journal = createWriteStream('e2e/out/logcat-continu.txt');
const logcat = spawn('adb', ['logcat', '-v', 'time'], { stdio: ['ignore', 'pipe', 'ignore'] });
logcat.stdout.pipe(journal);
const finJournal = () => {
  logcat.kill();
  const lignes = readFileSync('e2e/out/logcat-continu.txt', 'utf8').split('\n');
  const utiles = lignes.filter((l) => /chromium|WebView|renderer|lowmem|lmkd|kill|crash|SIGSEGV|OOM|ActivityManager|Capacitor|AndroidRuntime|DEBUG|libc|GL/i.test(l));
  console.log(`      journal continu (${lignes.length} lignes), dernières lignes utiles :\n${utiles.slice(-60).map((l) => '      | ' + l.trim()).join('\n')}`);
};

let error = null;
try {
  const t0 = Date.now();
  const page = await launch(APK);
  // Le titre s'affiche une fois toutes les images peintes chargées depuis les fichiers de l'appli.
  await until(page, 'le jeu démarre', () => window.__kev?.ui() === 'title' && !!document.querySelector('#b-play'), 120000);
  check(true, `appli ouverte et écran titre affiché en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  check(await page.evaluate(() => window.__kev.version) === VERSION, `version affichée : ${VERSION}`);
  check(await page.evaluate(() => window.Capacitor?.isNativePlatform() && document.documentElement.classList.contains('natif')), 'pont natif Capacitor actif');
  check((await sh('logcat -d -s Capacitor/Console:*')).includes(`KEVECHO natif prêt v${VERSION}`), `plugin App branché (journal : « natif prêt v${VERSION} »)`);
  // Résonance se joue à l'horizontale : l'appli s'ouvre en paysage, sans l'invite « Tourne ton téléphone ».
  const ecranOuvert = await page.evaluate(() => ({ w: innerWidth, h: innerHeight, invite: getComputedStyle(document.getElementById('rotate')).display !== 'none', overflow: document.documentElement.scrollWidth > innerWidth + 1 }));
  check(ecranOuvert.w > ecranOuvert.h && !ecranOuvert.invite && !ecranOuvert.overflow, `paysage imposé, sans invite à tourner le téléphone ni débordement (${JSON.stringify(ecranOuvert)})`);
  await shot('1-titre');

  // Options au doigt depuis le titre ; le retour les referme.
  await toucherVers(page, '#b-options', 'options au toucher', menu, 'options');
  await retourVers(page, 'retour depuis les options : titre', menu, 'title');

  // Nouvelle partie, commandes tactiles affichées.
  await toucherVers(page, '#b-play', 'nouvelle partie au toucher', () => window.__kev.ui() === 'none' && window.__kev.state()?.mode === 'play');
  if (!(await until(page, 'Lio au sol', () => window.__kev.state()?.player.onGround, 15000))) throw new Error("la partie n'a pas démarré");
  check(await page.evaluate(() => { const z = document.querySelector('.stick-zone'); return !!z && z.getClientRects().length > 0; }), 'commandes tactiles affichées (joystick et boutons)');
  await sleep(1000);
  await shot('2-sanctuaire');

  // Saut au doigt : Lio s'élève.
  const y0 = (await joueur(page)).y;
  await tapOn(page, '.tb-jump', { holdMs: 300, background: true });
  const saut = await until(page, 'saut au doigt', (y) => window.__kev.state().player.y < y - 8, 4000, y0);
  if (!check(saut, 'bouton Saut : Lio saute')) await diag('saut');
  await sleep(1200);

  // Joystick : le doigt posé et poussé vers la droite fait courir Lio.
  const x0 = (await joueur(page)).x;
  const z = await page.evaluate(() => { const b = document.querySelector('.stick-zone').getBoundingClientRect(); return { x: b.x + 90, y: b.bottom - 90 }; });
  const a = await screenPoint(page, z.x, z.y);
  const b = await screenPoint(page, z.x + 60, z.y);
  await sh(`input swipe ${a.x} ${a.y} ${b.x} ${b.y} 2500`);
  await sleep(300);
  const dx = (await joueur(page)).x - x0;
  if (!check(Math.abs(dx) > 30, `joystick tactile : Lio court de ${dx.toFixed(0)} px`)) await diag('joystick');

  const fps = await measureFps(page);
  check(fps >= MIN_FPS, `cadence en jeu : ${fps.toFixed(0)} images/s (minimum ${MIN_FPS} sur l'émulateur)`);

  // La course a pu ouvrir un bandeau (objet ramassé) ou un dialogue : la carte ne s'ouvre qu'en jeu.
  // On le passe au doigt, comme un joueur (le bandeau ne se ferme qu'après 40 images).
  for (let essai = 1; essai <= 8; essai++) {
    const mode = await page.evaluate(() => window.__kev.state().mode);
    if (mode === 'play') break;
    console.log(`      mode ${mode} : toucher Saut pour le passer`);
    await sleep(2500);
    await tapOn(page, '.tb-jump', { holdMs: 150 });
  }
  check(await page.evaluate(() => window.__kev.state().mode === 'play'), 'en jeu, sans bandeau ni dialogue');
  // Carte au bouton ; le retour la referme.
  await toucherVers(page, '[data-menu="map"]', 'carte au toucher', menu, 'map');
  await shot('3-carte');
  await retourVers(page, 'retour sur la carte : la partie reprend', menu, 'none');

  // Bouton retour en jeu : pause ; une deuxième fois : la partie reprend.
  await retourVers(page, "retour en jeu : pause (l'appli ne se ferme pas)", menu, 'pause');
  await shot('4-pause');
  await retourVers(page, 'retour en pause : la partie reprend', menu, 'none');

  // Arrière-plan (bouton accueil) : partie enregistrée, pause au retour.
  await page.evaluate(() => localStorage.removeItem('kevecho.save.0'));
  await homeAndBack();
  await sleep(1500);
  const sauve = await page.evaluate(() => (localStorage.getItem('kevecho.save.0') || '').length > 20);
  const m = await page.evaluate(() => window.__kev.ui());
  if (!check(sauve && m === 'pause', `après un passage en arrière-plan : partie enregistrée (${sauve}) et en pause (${m})`)) await diag('après accueil');
  if (m !== 'pause') await back();

  // Téléphone tenu à la verticale : l'appli reste en paysage, menu de pause entier, jeu plein écran.
  await rotate(page, 0);
  const tenue = await page.evaluate(() => {
    const inside = (el) => { const r = el?.getBoundingClientRect(); return !!r && r.width > 0 && r.left >= -1 && r.right <= innerWidth + 1 && r.top >= -1 && r.bottom <= innerHeight + 1; };
    const btns = [...document.querySelectorAll('#ui .screen .menu button')];
    const c = document.getElementById('game').getBoundingClientRect();
    return { w: innerWidth, h: innerHeight, landscape: innerWidth > innerHeight, overflow: document.documentElement.scrollWidth > innerWidth + 1, scene: c.width >= innerWidth - 2 && c.height >= innerHeight - 2, menu: btns.length === 4 && btns.every(inside) };
  });
  check(tenue.landscape && !tenue.overflow && tenue.scene && tenue.menu, `téléphone à la verticale : toujours en paysage, jeu plein écran et menu de pause entier (${JSON.stringify(tenue)})`);
  await shot('5-pause');

  // « Sauvegarder et quitter » au doigt, « Continuer » proposé au titre, puis sortie.
  await toucherVers(page, '#b-quit', 'titre après « Sauvegarder et quitter »', menu, 'title');
  check(await page.evaluate(() => !!document.querySelector('#b-continue')), 'partie gardée : « Continuer » proposé au titre');
  await sleep(800);
  await back();
  await sleep(2500);
  if (!check(!(await inForeground()), "retour depuis le titre : l'appli se ferme")) await diag('retour au titre');
  logcat.kill();
} catch (err) {
  error = err;
  finJournal();
}
await finish(error);
