import { describe, expect, it } from 'vitest';
import {
  buildElbowPaths,
  elbowBarSide,
  elbowMirrorTransform,
  elbowPillarSide,
  elbowSupportsSegmented,
  exportElbowCellSize,
  resolveElbowRadii,
} from './elbowGeometry';
import { LayoutImportError, parseLayoutJson } from './layoutSchema';

function layoutJson(widgetOverrides: Record<string, unknown>): string {
  return JSON.stringify({
    version: 2,
    config: { title: 'Test', columns: 12, rows: 6, rowHeight: 50, gap: 6, themeId: 'classic' },
    widgets: [
      {
        id: 'w1',
        type: 'elbow',
        col: 1,
        row: 1,
        colSpan: 4,
        rowSpan: 2,
        label: 'ELBOW',
        color: 'primary',
        ...widgetOverrides,
      },
    ],
  });
}

import type { ElbowGeometryInput } from './elbowGeometry';

const BOX = { width: 400, height: 120, barH: 28, pillarW: 124 };

function corner(overrides: Partial<ElbowGeometryInput> = {}) {
  return buildElbowPaths({ variant: 'top-left', ...BOX, ...overrides });
}

describe('classic radii (§3.2)', () => {
  it('defaults to outer = half the pillar, inner = half the outer', () => {
    expect(resolveElbowRadii(124, 28)).toEqual({ outer: 62, inner: 31 });
    expect(resolveElbowRadii(90, 20)).toEqual({ outer: 45, inner: 22.5 });
  });

  it('outer curve bigger than the bar makes the inner follow at outer − bar', () => {
    // LCARdS elbow.segment: the bend keeps the bar's width all the way round.
    expect(resolveElbowRadii(124, 28, 80)).toEqual({ outer: 80, inner: 52 });
  });

  it('explicit inner curve wins over the classic rule', () => {
    expect(resolveElbowRadii(124, 28, 62, 10)).toEqual({ outer: 62, inner: 10 });
  });

  it('inner never exceeds outer', () => {
    expect(resolveElbowRadii(124, 28, 20, 40)).toEqual({ outer: 20, inner: 20 });
  });

  it('zero outer curve is a square corner', () => {
    expect(resolveElbowRadii(124, 28, 0, 0)).toEqual({ outer: 0, inner: 0 });
  });
});

describe('corner path (§3.2)', () => {
  it('top-left starts at the outer arc and ends closed, with both arcs', () => {
    const { outer, radii } = corner();
    expect(radii).toEqual({ outer: 62, inner: 31 });
    expect(outer).toMatch(/^M 62 0 L 400 0 L 400 28 L 155 28 /);
    expect(outer).toContain('A 31 31 0 0 0 124 59');
    expect(outer).toContain('A 62 62 0 0 1 62 0');
    expect(outer.endsWith(' Z')).toBe(true);
  });

  it('radius controls change the curve', () => {
    const small = corner({ outerCurve: 20, innerCurve: 10 });
    const big = corner({ outerCurve: 100, innerCurve: 50 });
    expect(small.outer).toContain('A 10 10 0 0 0 124 38');
    expect(small.outer).toContain('A 20 20 0 0 1 20 0');
    expect(big.outer).toContain('A 50 50 0 0 0 124 78');
    expect(big.outer).toContain('A 100 100 0 0 1 100 0');
    expect(small.outer).not.toBe(big.outer);
  });

  it('outer radius is capped at the box smaller side (LCARdS clamp)', () => {
    const { radii } = corner({ width: 200, height: 50, outerCurve: 120 });
    expect(radii.outer).toBe(50);
  });

  it('inner radius is capped so the arc stays inside the box', () => {
    const { radii } = corner({ width: 200, height: 60, innerCurve: 100 });
    expect(radii.inner).toBeLessThanOrEqual(60 - 28);
  });

  it('mirror transforms map the canonical path onto the other corners', () => {
    expect(elbowMirrorTransform('top-left', 400, 120)).toBeUndefined();
    expect(elbowMirrorTransform('top-right', 400, 120)).toBe('translate(400 0) scale(-1 1)');
    expect(elbowMirrorTransform('bottom-left', 400, 120)).toBe('translate(0 120) scale(1 -1)');
    expect(elbowMirrorTransform('bottom-right', 400, 120)).toBe('translate(400 120) scale(-1 -1)');
    // Footer variants mirror the header canonical shapes.
    expect(elbowMirrorTransform('footer-contained', 400, 120)).toBe('translate(400 120) scale(-1 -1)');
    expect(elbowMirrorTransform('diagonal-cap-footer-right', 400, 120)).toBe('translate(400 120) scale(-1 -1)');
  });
});

describe('diagonal caps (§3.2)', () => {
  it('45° cuts are straight lines as long as the radii, with no arcs', () => {
    const { outer } = buildElbowPaths({ variant: 'diagonal-cap-left', ...BOX });
    expect(outer).not.toContain('A ');
    // Outer cut: 62·cos45 ≈ 43.84 along the bar and down the side.
    expect(outer.startsWith('M 43.84 0')).toBe(true);
    expect(outer).toContain('L 0 43.84');
    // Inner cut: 31·cos45 ≈ 21.92.
    expect(outer).toContain('L 145.92 28 L 124 49.92');
    expect(outer.endsWith(' Z')).toBe(true);
  });

  it('a smaller angle runs the cut further along the bar', () => {
    const shallow = buildElbowPaths({
      variant: 'diagonal-cap-left',
      ...BOX,
      diagonalAngle: 20,
    });
    const steep = buildElbowPaths({
      variant: 'diagonal-cap-left',
      ...BOX,
      diagonalAngle: 70,
    });
    // 20°: cut runs 62·cos20 ≈ 58.26 along the bar, 21.21 down the side.
    expect(shallow.outer.startsWith('M 58.26 0')).toBe(true);
    expect(shallow.outer).toContain('L 0 21.21');
    // 70°: 62·cos70 ≈ 21.21 along the bar, 58.26 down the side.
    expect(steep.outer.startsWith('M 21.21 0')).toBe(true);
    expect(steep.outer).toContain('L 0 58.26');
  });

  it('0° is a square corner', () => {
    const { outer } = buildElbowPaths({
      variant: 'diagonal-cap-left',
      ...BOX,
      diagonalAngle: 0,
    });
    expect(outer.startsWith('M 62 0')).toBe(true);
    expect(outer).toContain('L 0 0');
  });
});

describe('contained and open variants (§3.2)', () => {
  it('header-contained has two outer arcs and two inner arcs', () => {
    const { outer } = buildElbowPaths({ variant: 'header-contained', ...BOX });
    const arcs = outer.match(/A \d+(\.\d+)? \d+(\.\d+)? 0 0 [01]/g) ?? [];
    expect(arcs).toHaveLength(4);
    expect(outer).toContain('A 62 62 0 0 0 0 62');
    expect(outer).toContain('A 62 62 0 0 0 338 0');
  });

  it('header-open is a plain rectangle with no arcs', () => {
    const { outer } = buildElbowPaths({ variant: 'header-open', ...BOX });
    expect(outer).not.toContain('A ');
    expect(outer).toBe('M 0 0 L 400 0 L 400 28 L 0 28 Z');
  });

  it('footer-open mirrors the header-open bar to the bottom', () => {
    const { outer, mirror } = buildElbowPaths({ variant: 'footer-open', ...BOX });
    expect(outer).toBe('M 0 0 L 400 0 L 400 28 L 0 28 Z');
    expect(mirror).toBe('translate(400 120) scale(-1 -1)');
  });
});

describe('segmented style (§3.2)', () => {
  it('corners get a concentric inner elbow offset by pillar + gap', () => {
    const { inner, innerOffset } = corner({ style: 'segmented', gap: 4 });
    expect(inner).toBeDefined();
    expect(innerOffset).toEqual({ x: 128, y: 32 });
    // Inner outer radius = outer inner radius less the gap (31 − 4 = 27).
    expect(inner).toContain('A 27 27 0 0 1 27 0');
  });

  it('gap is honoured in the inner offset', () => {
    const { innerOffset } = corner({ style: 'segmented', gap: 10 });
    expect(innerOffset).toEqual({ x: 134, y: 38 });
  });

  it('contained and open variants always draw simple', () => {
    expect(elbowSupportsSegmented('header-contained')).toBe(false);
    expect(elbowSupportsSegmented('footer-open')).toBe(false);
    expect(elbowSupportsSegmented('top-left')).toBe(true);
    expect(elbowSupportsSegmented('diagonal-cap-right')).toBe(true);
    const { inner } = buildElbowPaths({
      variant: 'header-contained',
      ...BOX,
      style: 'segmented',
    });
    expect(inner).toBeUndefined();
  });

  it('no inner elbow when the box is too small to fit one', () => {
    const { inner } = buildElbowPaths({
      variant: 'top-left',
      width: 150,
      height: 60,
      barH: 28,
      pillarW: 124,
      style: 'segmented',
    });
    expect(inner).toBeUndefined();
  });

  it('diagonal caps segment with the same cut angle', () => {
    const { inner } = buildElbowPaths({
      variant: 'diagonal-cap-left',
      ...BOX,
      style: 'segmented',
      diagonalAngle: 30,
    });
    expect(inner).toBeDefined();
    expect(inner).not.toContain('A ');
  });
});

describe('variant helpers', () => {
  it('pillar side and bar side follow the variant', () => {
    expect(elbowPillarSide('top-left')).toBe('left');
    expect(elbowPillarSide('bottom-right')).toBe('right');
    expect(elbowPillarSide('diagonal-cap-footer-left')).toBe('left');
    expect(elbowPillarSide('header-contained')).toBeNull();
    expect(elbowPillarSide('footer-open')).toBeNull();
    expect(elbowBarSide('top-left')).toBe('top');
    expect(elbowBarSide('bottom-right')).toBe('bottom');
    expect(elbowBarSide('diagonal-cap-footer-right')).toBe('bottom');
    expect(elbowBarSide('header-open')).toBe('top');
  });
});

describe('export cell size', () => {
  it('derives exact px from the canvas preset', () => {
    // 1024-wide grid, 12 columns, 6 px gap: col = (1024 − 66) / 12 = 79.83…
    const { width, height } = exportElbowCellSize(4, 2, 12, 50, 6, 1024);
    expect(width).toBe(337);
    expect(height).toBe(106);
  });

  it('falls back to the 1400 px export width without a preset', () => {
    const { width } = exportElbowCellSize(4, 2, 12, 50, 6);
    expect(width).toBe(463);
  });
});

describe('schema (§6.1)', () => {
  it('accepts the new elbow fields and keeps them on parse', () => {
    const doc = parseLayoutJson(
      layoutJson({
        corner: 'diagonal-cap-footer-right',
        elbowStyle: 'segmented',
        elbowOuterCurve: 80,
        elbowInnerCurve: 40,
        elbowGap: 6,
        elbowDiagonalAngle: 30,
      }),
    );
    const w = doc.widgets[0];
    expect(w.corner).toBe('diagonal-cap-footer-right');
    expect(w.elbowStyle).toBe('segmented');
    expect(w.elbowOuterCurve).toBe(80);
    expect(w.elbowInnerCurve).toBe(40);
    expect(w.elbowGap).toBe(6);
    expect(w.elbowDiagonalAngle).toBe(30);
  });

  it('accepts all twelve variants', () => {
    for (const variant of [
      'top-left',
      'top-right',
      'bottom-left',
      'bottom-right',
      'header-contained',
      'footer-contained',
      'header-open',
      'footer-open',
      'diagonal-cap-left',
      'diagonal-cap-right',
      'diagonal-cap-footer-left',
      'diagonal-cap-footer-right',
    ]) {
      expect(() => parseLayoutJson(layoutJson({ corner: variant }))).not.toThrow();
    }
  });

  it('old documents without the new fields still load (defaults apply)', () => {
    const doc = parseLayoutJson(layoutJson({}));
    const w = doc.widgets[0];
    expect(w.corner).toBeUndefined();
    expect(w.elbowStyle).toBeUndefined();
    expect(w.elbowOuterCurve).toBeUndefined();
    expect(doc.version).toBe(2);
  });

  it('rejects out-of-range elbow values with named issues', () => {
    expect(() => parseLayoutJson(layoutJson({ elbowGap: 99 }))).toThrow(LayoutImportError);
    expect(() => parseLayoutJson(layoutJson({ elbowDiagonalAngle: 100 }))).toThrow(LayoutImportError);
    expect(() => parseLayoutJson(layoutJson({ elbowOuterCurve: -5 }))).toThrow(LayoutImportError);
    try {
      parseLayoutJson(layoutJson({ elbowGap: 99 }));
    } catch (err) {
      expect(err).toBeInstanceOf(LayoutImportError);
      expect((err as LayoutImportError).issues.join(' ')).toContain('elbowGap');
    }
  });

  it('rejects an unknown variant', () => {
    expect(() => parseLayoutJson(layoutJson({ corner: 'round' }))).toThrow(LayoutImportError);
  });
});
