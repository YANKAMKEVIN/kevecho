import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = new URL('..', import.meta.url).pathname;

function files(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = join(dir, name);
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...files(rel));
    else if (rel.endsWith('.ts')) out.push(rel);
  }
  return out;
}

describe('structure du code', () => {
  it('aucun fichier TypeScript de plus de 400 lignes (on découpe par responsabilité)', () => {
    const big = ['src', 'tests', 'e2e', 'scripts']
      .flatMap(files)
      .map((f) => ({ f, n: readFileSync(join(ROOT, f), 'utf8').split('\n').length }))
      .filter((x) => x.n > 400);
    expect(big).toEqual([]);
  });

  it('la simulation ne dépend ni du DOM, ni du rendu, ni de l\'interface', () => {
    const bad = files('src/sim').filter((f) => {
      const t = readFileSync(join(ROOT, f), 'utf8');
      return /from '\.\.\/(render|ui|audio)\//.test(t) || /\b(document|window)\./.test(t);
    });
    expect(bad).toEqual([]);
  });
});
