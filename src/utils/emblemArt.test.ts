import { describe, expect, it } from 'vitest';
import { EMBLEM_ART, EMBLEM_VARIANTS, emblemSvgMarkup } from './emblemArt';

describe('emblem variants', () => {
  it('has all seven approved emblems', () => {
    expect(EMBLEM_VARIANTS.map((v) => v.id)).toEqual([
      'seal', 'plain', 'tng', 'alt-future', 'future-imperfect', 'kelvin', 'tos',
    ]);
    for (const v of EMBLEM_VARIANTS) expect(v.attribution.length).toBeGreaterThan(0);
  });
  it('six are scalable SVG, seal is raster', () => {
    expect(Object.keys(EMBLEM_ART)).toHaveLength(6);
    expect(emblemSvgMarkup('seal')).toBeNull();
    for (const id of Object.keys(EMBLEM_ART) as (keyof typeof EMBLEM_ART)[]) {
      expect(emblemSvgMarkup(id)).toContain(`viewBox="${EMBLEM_ART[id].viewBox}"`);
    }
  });
  it('keeps approved geometry markers', () => {
    expect(EMBLEM_ART['alt-future'].inner).toContain('stroke-width="30"'); // band 30
    expect(EMBLEM_ART['future-imperfect'].inner).toContain('stroke-width="5.7"');
    expect(EMBLEM_ART['future-imperfect'].inner.match(/<rect/g)).toHaveLength(4);
  });
});
