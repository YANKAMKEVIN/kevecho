import { defineConfig, devices } from '@playwright/test';

// Port configurable (PW_PORT) pour ne pas entrer en conflit avec d'autres serveurs locaux.
// Jamais de serveur déjà lancé réutilisé : un autre projet peut occuper le port
// (strictPort fait alors échouer le lancement, et boot() vérifie que c'est bien Résonance).
const PORT = Number(process.env.PW_PORT ?? 4173);
const URL = `http://localhost:${PORT}/`;

export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  // Aucune reprise : un test qui ne passe qu'au second essai est un défaut à corriger, pas à masquer.
  retries: 0,
  workers: process.env.CI ? undefined : 2,
  reporter: process.env.CI ? 'github' : 'list',
  // Captures de référence : pas de lissage des contours de police (rendu identique d'une machine à l'autre).
  use: {
    baseURL: URL,
    trace: 'off',
    launchOptions: { args: ['--font-render-hinting=none'], ...(process.env.PW_CHROMIUM ? { executablePath: process.env.PW_CHROMIUM } : {}) },
  },
  webServer: { command: `npx vite preview --port ${PORT} --strictPort`, url: URL, reuseExistingServer: false, timeout: 60_000 },
  projects: [
    // La partie rejouée en entier tourne une fois, sur ordinateur ; les commandes tactiles et la grille du top 10, sur mobile.
    { name: 'ordinateur', testIgnore: /mobile\.spec|grille\.spec/, use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 720 } } },
    { name: 'mobile', testIgnore: /replay\.spec|clavier-manette\.spec/, use: { ...devices['Pixel 7'], viewport: { width: 915, height: 412 }, isMobile: true, hasTouch: true } },
  ],
});
