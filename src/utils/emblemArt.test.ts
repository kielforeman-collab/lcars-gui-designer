import { describe, expect, it } from 'vitest';
import { EMBLEM_ART, EMBLEM_VARIANTS, emblemSvgMarkup, scopeSvgIds } from './emblemArt';

describe('emblemArt', () => {
  it('registers all seven emblem variants with unique ids', () => {
    expect(EMBLEM_VARIANTS.map((v) => v.id)).toEqual([
      'seal', 'plain', 'tng', 'alt-future', 'future-imperfect', 'kelvin', 'tos',
    ]);
  });

  it('provides vector SVG markup for all 7 emblems with valid XML (no unbound rdf: prefixes)', () => {
    expect(Object.keys(EMBLEM_ART)).toHaveLength(7);
    for (const id of Object.keys(EMBLEM_ART) as (keyof typeof EMBLEM_ART)[]) {
      const svg = emblemSvgMarkup(id);
      expect(svg).toContain(`viewBox="${EMBLEM_ART[id].viewBox}"`);
      expect(svg).not.toContain('rdf:RDF');
      expect(svg).not.toContain('xlink:href');
    }
  });

  it('scopes internal SVG ids per instance to avoid duplicate DOM ids', () => {
    const a = scopeSvgIds(EMBLEM_ART.tng.inner, ':r1:');
    const b = scopeSvgIds(EMBLEM_ART.tng.inner, ':r2:');
    expect(a).toContain('id="r1-tng-');
    expect(a).toContain('url(#r1-tng-');
    expect(a).toContain('href="#r1-tng-');
    expect(b).toContain('id="r2-tng-');
    expect(a).not.toBe(b);
  });

  it('preserves Kiel-approved geometry traits on custom deltas', () => {
    expect(EMBLEM_ART['alt-future'].inner).toContain('stroke-width="30"'); // band 30
    expect(EMBLEM_ART['future-imperfect'].inner).toContain('stroke-width="5.7"');
    expect(EMBLEM_ART['future-imperfect'].inner.match(/<rect/g)).toHaveLength(4);
  });
});
