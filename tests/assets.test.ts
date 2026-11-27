import { describe, expect, it } from 'vitest';
import { IMAGE_NAMES, parseManifest } from '../src/render/assets';

describe('manifeste des illustrations', () => {
  it('garde les noms connus, dans l\'ordre, sans doublon', () => {
    expect(parseManifest(['lio', 'tex_ambre', 'lio', 'inconnu', 42, null])).toEqual(['lio', 'tex_ambre']);
  });

  it('un manifeste vide signifie aucune image (pas de requêtes inutiles)', () => {
    expect(parseManifest([])).toEqual([]);
  });

  it('un contenu illisible donne null (repli : tout tenter)', () => {
    expect(parseManifest({ lio: true })).toBeNull();
    expect(parseManifest('lio')).toBeNull();
    expect(parseManifest(undefined)).toBeNull();
  });

  it('accepte la liste complète', () => {
    expect(parseManifest([...IMAGE_NAMES])).toHaveLength(IMAGE_NAMES.length);
  });
});
