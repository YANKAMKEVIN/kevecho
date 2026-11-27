/**
 * Chargement des illustrations peintes. Chaque image est optionnelle :
 * si elle manque, le moteur de rendu dessine une version procédurale.
 */
export const IMAGE_NAMES = [
  'titre', 'logo', 'icone',
  'fond_sanctuaire', 'fond_ambre', 'fond_fonge', 'fond_aqueduc', 'fond_fonderie', 'fond_beffroi',
  'mid_ambre', 'mid_fonge', 'mid_aqueduc', 'mid_fonderie', 'mid_beffroi',
  'tex_sanctuaire', 'tex_ambre', 'tex_fonge', 'tex_aqueduc', 'tex_fonderie', 'tex_beffroi',
  'lio', 'lio_portrait', 'lio_0', 'lio_1', 'lio_2', 'lio_3', 'lio_4', 'lio_5', 'lio_6', 'lio_7',
  'mere_carillon', 'tintin',
  'e_rampemousse', 'e_chauvecloche', 'e_sporelin', 'e_luciodard', 'e_crabegong', 'e_meduse',
  'e_fondeux', 'e_salamandre', 'e_sentinelle', 'e_spectre',
  'b_gardien', 'b_reine', 'b_leviathan', 'b_fondeur', 'b_sourdine',
  'o_cloche_repos', 'o_cloche_eteinte', 'o_porte_scellee', 'o_cristal_sourd', 'o_coffre', 'o_fragment',
  'o_note', 'o_carillon_coeur', 'o_pieux',
  'r_elan', 'r_agrippe', 'r_echo', 'r_envol', 'r_plongeon',
] as const;
export type ImageName = (typeof IMAGE_NAMES)[number];

export type Drawable = HTMLImageElement | HTMLCanvasElement;

const images = new Map<string, Drawable>();
/** Versions recadrées (bords transparents retirés) des sprites. */
const trimmed = new Map<string, { img: Drawable; ox: number; oy: number; w: number; h: number }>();

export function img(name: string): Drawable | null {
  return images.get(name) ?? null;
}

export function hasImg(name: string): boolean {
  return images.has(name);
}

function loadOne(name: string, base: string): Promise<void> {
  return new Promise((resolve) => {
    const im = new Image();
    im.decoding = 'async';
    im.onload = () => {
      images.set(name, im);
      resolve();
    };
    im.onerror = () => resolve();
    im.src = `${base}${name}.webp`;
  });
}

/**
 * Filtre le manifeste publié avec les images (liste des fichiers présents).
 * Les noms inconnus sont ignorés ; un manifeste illisible donne null.
 */
export function parseManifest(raw: unknown): ImageName[] | null {
  if (!Array.isArray(raw)) return null;
  const known = new Set<string>(IMAGE_NAMES);
  const out: ImageName[] = [];
  for (const n of raw) {
    if (typeof n === 'string' && known.has(n) && !out.includes(n as ImageName)) out.push(n as ImageName);
  }
  return out;
}

async function fetchManifest(base: string): Promise<ImageName[] | null> {
  try {
    const res = await fetch(`${base}manifest.json`, { cache: 'no-cache' });
    if (!res.ok) return null;
    return parseManifest(await res.json());
  } catch {
    return null;
  }
}

/** Charge les images listées par le manifeste (ou toutes, s'il manque). */
export async function loadImages(base: string, onProgress?: (done: number, total: number) => void): Promise<void> {
  const list = (await fetchManifest(base)) ?? [...IMAGE_NAMES];
  let done = 0;
  const total = list.length;
  // Lots parallèles limités (réseau mobile).
  const queue = [...list];
  const worker = async (): Promise<void> => {
    for (;;) {
      const n = queue.shift();
      if (!n) return;
      await loadOne(n, base);
      done++;
      onProgress?.(done, total);
    }
  };
  await Promise.all([worker(), worker(), worker(), worker(), worker(), worker()]);
}

/** Retire les marges transparentes d'un sprite pour l'aligner proprement. */
export function trimmedSprite(name: string): { img: Drawable; w: number; h: number } | null {
  const cached = trimmed.get(name);
  if (cached) return cached;
  const src = images.get(name);
  if (!src) return null;
  const w = src.width;
  const h = src.height;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(src, 0, 0);
  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  try {
    const data = ctx.getImageData(0, 0, w, h).data;
    for (let y = 0; y < h; y += 2) {
      for (let x = 0; x < w; x += 2) {
        if ((data[(y * w + x) * 4 + 3] ?? 0) > 24) {
          if (x < minX) minX = x;
          if (x > maxX) maxX = x;
          if (y < minY) minY = y;
          if (y > maxY) maxY = y;
        }
      }
    }
  } catch {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }
  if (maxX <= minX || maxY <= minY) {
    minX = 0;
    minY = 0;
    maxX = w - 1;
    maxY = h - 1;
  }
  const tw = maxX - minX + 1;
  const th = maxY - minY + 1;
  const out = document.createElement('canvas');
  out.width = tw;
  out.height = th;
  out.getContext('2d')?.drawImage(src, minX, minY, tw, th, 0, 0, tw, th);
  const res = { img: out, ox: minX, oy: minY, w: tw, h: th };
  trimmed.set(name, res);
  return res;
}

/** Copie blanche d'un sprite (flash de dégâts). */
const flashCache = new Map<string, HTMLCanvasElement>();
export function flashSprite(name: string): HTMLCanvasElement | null {
  const hit = flashCache.get(name);
  if (hit) return hit;
  const t = trimmedSprite(name);
  if (!t) return null;
  const c = document.createElement('canvas');
  c.width = t.w;
  c.height = t.h;
  const ctx = c.getContext('2d');
  if (!ctx) return null;
  ctx.drawImage(t.img, 0, 0);
  ctx.globalCompositeOperation = 'source-atop';
  ctx.fillStyle = '#fff6e0';
  ctx.fillRect(0, 0, t.w, t.h);
  flashCache.set(name, c);
  return c;
}
