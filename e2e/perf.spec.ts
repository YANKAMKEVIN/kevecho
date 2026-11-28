import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { expect, test } from '@playwright/test';
import { boot, kev, simRate, type LoopStats } from './kev';

/**
 * Mesure de perf automatisée : temps de calcul par image (simulation + rendu)
 * et régularité de l'affichage dans une salle peuplée, sans ralentissement
 * puis avec le processeur ralenti ×4 (protocole DevTools), ce qui approche un
 * téléphone d'entrée de gamme. Les chiffres sont écrits dans
 * test-results/perf-<projet>.json, joints au rapport et, en CI, au résumé du job.
 *
 * Les seuils sont larges (le navigateur de test dessine sans carte graphique) :
 * ils attrapent une régression grossière, les chiffres servent à suivre la tendance.
 */

interface Sample {
  cpu: number;
  /** Temps de calcul moyen par image (ms). */
  workMs: number;
  /** Images affichées par seconde. */
  fps: number;
  /** 95e centile de l'écart entre deux images (ms). */
  p95FrameMs: number;
  /** Pas de simulation par seconde de temps utile. */
  simRate: number;
  quality: number;
}

async function measure(page: import('@playwright/test').Page, cpu: number): Promise<Sample> {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  await page.waitForTimeout(500);
  const r = await page.evaluate(async () => {
    const k = (window as unknown as { __kev: { loop(): LoopStats; quality(): number } }).__kev;
    const gaps: number[] = [];
    let prev = performance.now();
    let on = true;
    const tick = (t: number): void => {
      gaps.push(t - prev);
      prev = t;
      if (on) requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    const a = k.loop();
    await new Promise((res) => setTimeout(res, 2000));
    const b = k.loop();
    on = false;
    gaps.sort((x, y) => x - y);
    return {
      workMs: (b.workMs - a.workMs) / Math.max(1, b.frames - a.frames),
      fps: ((b.frames - a.frames) * 1000) / (b.now - a.now),
      p95FrameMs: gaps[Math.floor(gaps.length * 0.95)] ?? 0,
      quality: k.quality(),
    };
  });
  const s = await simRate(page, 1500, 600);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
  await cdp.detach();
  return { cpu, ...r, simRate: s.rate };
}

test('mesure de perf dans une salle peuplée', async ({ page }, info) => {
  test.skip(info.project.use.browserName !== undefined && info.project.use.browserName !== 'chromium', 'mesure via le protocole DevTools de Chromium');
  test.setTimeout(90_000);
  await boot(page);
  await kev(page, (k) => {
    k.start(0, true);
    k.grant(['elan', 'agrippe']);
    // Racines Suspendues : grande salle sur deux écrans, trois ennemis qui chassent Lio.
    k.teleport('fon2', 5 * 16, 30 * 16);
  });
  await expect.poll(() => kev(page, (k) => k.state()?.roomId)).toBe('fon2');
  const samples = [await measure(page, 1), await measure(page, 4)];
  const report = { project: info.project.name, date: new Date().toISOString(), samples };
  mkdirSync('test-results', { recursive: true });
  const file = `test-results/perf-${info.project.name}.json`;
  writeFileSync(file, JSON.stringify(report, null, 2));
  await info.attach(`perf-${info.project.name}`, { body: JSON.stringify(report, null, 2), contentType: 'application/json' });
  const summary = process.env.GITHUB_STEP_SUMMARY;
  if (summary) {
    const rows = samples.map((s) => `| ${info.project.name} | ×${s.cpu} | ${s.workMs.toFixed(2)} | ${s.fps.toFixed(0)} | ${s.p95FrameMs.toFixed(1)} | ${s.simRate.toFixed(1)} | ${s.quality.toFixed(1)} |`);
    appendFileSync(summary, ['', `### Perf (${info.project.name})`, '', '| Projet | Processeur | Calcul/image (ms) | Images/s | 95e centile (ms) | Pas/s | Qualité |', '|---|---|---|---|---|---|---|', ...rows, ''].join('\n'));
  }
  console.log(JSON.stringify(report));
  const [normal, slow] = samples as [Sample, Sample];
  // Sans ralentissement : une image coûte bien moins que son budget de 16,7 ms.
  expect(normal.workMs).toBeLessThan(12);
  // Processeur ×4 : la simulation garde sa cadence (rattrapage par pas fixes).
  expect(slow.simRate).toBeGreaterThan(55);
  expect(slow.simRate).toBeLessThan(65);
});
