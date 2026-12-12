import { describe, expect, it } from 'vitest';
import type { LayoutDocument, LcarsWidget } from '../types/lcars';
import {
  DPAD_LABEL_ZONES,
  DPAD_SEGMENT_IDS,
  DPAD_SEGMENT_PATHS,
  defaultDpadSegments,
  dpadLabelFontUnits,
  dpadSvgInner,
  dpadSvgPx,
  dpadValueIsActive,
  resolveDpadSegments,
} from './dpad';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { parseLayoutJson } from './layoutSchema';

/**
 * D-pad checks (borrowed from LCARdS — see src/utils/dpad.ts): the
 * nine segment paths, the defaults, the label fit, the "on" test, the
 * schema round trip, and the HTML/YAML exports carrying the segments.
 */

function dpadDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'D-pad test',
      columns: 12,
      rows: 10,
      rowHeight: 44,
      gap: 6,
      themeId: 'picard',
    },
    widgets: [
      {
        id: 'w-dpad',
        type: 'dpad',
        col: 1,
        row: 1,
        colSpan: 3,
        rowSpan: 3,
        label: 'NAV PAD',
        color: 'primary',
        dpadSegments: defaultDpadSegments(),
      } as LcarsWidget,
    ],
  };
}

describe('D-pad geometry (LCARdS)', () => {
  it('has exactly nine segments', () => {
    expect(DPAD_SEGMENT_IDS).toHaveLength(9);
    expect(new Set(DPAD_SEGMENT_IDS).size).toBe(9);
    for (const id of DPAD_SEGMENT_IDS) {
      expect(DPAD_SEGMENT_PATHS[id]).toBeTruthy();
      expect(DPAD_LABEL_ZONES[id]).toBeTruthy();
    }
  });

  it('segment paths are relative moveto paths in the 80×80 viewBox', () => {
    for (const id of DPAD_SEGMENT_IDS) {
      const d = DPAD_SEGMENT_PATHS[id];
      expect(d.startsWith('m')).toBe(true);
      // Only SVG path commands, numbers, dots, commas, minus signs.
      expect(d).toMatch(/^[mvhcsz0-9.,\- ]+$/);
      expect(d.endsWith('z')).toBe(true);
    }
  });

  it('label zones sit inside the 80×80 viewBox', () => {
    for (const id of DPAD_SEGMENT_IDS) {
      const z = DPAD_LABEL_ZONES[id];
      expect(z.x).toBeGreaterThanOrEqual(0);
      expect(z.y).toBeGreaterThanOrEqual(0);
      expect(z.x + z.width).toBeLessThanOrEqual(80);
      expect(z.y + z.height).toBeLessThanOrEqual(80);
    }
  });
});

describe('D-pad defaults', () => {
  it('defaults to nine segments with labels and colours', () => {
    const segs = defaultDpadSegments();
    expect(segs).toHaveLength(9);
    expect(segs.map((s) => s.id)).toEqual(DPAD_SEGMENT_IDS);
    for (const s of segs) {
      expect(s.label.length).toBeGreaterThan(0);
      expect(s.color).toBeTruthy();
      expect(s.inactiveColor).toBe('muted');
    }
  });

  it('defaults to only the centre lit', () => {
    const segs = defaultDpadSegments();
    expect(segs.find((s) => s.id === 'center')?.active).toBe(true);
    for (const seg of segs.filter((s) => s.id !== 'center')) {
      expect(seg.active).toBe(false);
    }
  });

  it('fills missing segments with defaults and keeps overrides', () => {
    expect(resolveDpadSegments(undefined)).toEqual(defaultDpadSegments());
    expect(resolveDpadSegments([])).toEqual(defaultDpadSegments());
    const partial = resolveDpadSegments([
      { id: 'up', label: 'VOL+', active: true },
    ]);
    expect(partial).toHaveLength(9);
    expect(partial.find((s) => s.id === 'up')).toMatchObject({
      label: 'VOL+',
      active: true,
    });
    expect(partial.find((s) => s.id === 'down')?.label).toBe('▼');
    expect(partial.find((s) => s.id === 'center')?.active).toBe(true);
  });
});

describe('D-pad binding state', () => {
  it('treats on/true/non-zero as active, everything else as off', () => {
    expect(dpadValueIsActive(true)).toBe(true);
    expect(dpadValueIsActive('on')).toBe(true);
    expect(dpadValueIsActive('ON')).toBe(true);
    expect(dpadValueIsActive('true')).toBe(true);
    expect(dpadValueIsActive('yes')).toBe(true);
    expect(dpadValueIsActive('1')).toBe(true);
    expect(dpadValueIsActive(1)).toBe(true);
    expect(dpadValueIsActive(0.5)).toBe(true);
    expect(dpadValueIsActive(false)).toBe(false);
    expect(dpadValueIsActive('off')).toBe(false);
    expect(dpadValueIsActive('false')).toBe(false);
    expect(dpadValueIsActive('no')).toBe(false);
    expect(dpadValueIsActive('0')).toBe(false);
    expect(dpadValueIsActive(0)).toBe(false);
    expect(dpadValueIsActive('Normal')).toBe(false);
    expect(dpadValueIsActive(null)).toBe(false);
    expect(dpadValueIsActive(undefined)).toBe(false);
  });
});

describe('D-pad label fit', () => {
  it('renders at the typography label size when the pad is large', () => {
    // 16 px label on a 270 px pad: 16 * 80 / 270 ≈ 4.74 units.
    const units = dpadLabelFontUnits('▲', 'up', 16, 270);
    expect(units).toBeCloseTo(4.74, 1);
  });

  it('shrinks to fit a narrow arrow zone on a small pad', () => {
    // The up arrow zone is 12×9.5 units; at 144 px the 16 px label
    // wants 8.9 units, which the 9.5-unit height caps to ~8.1.
    const units = dpadLabelFontUnits('▲', 'up', 16, 144);
    expect(units).toBeLessThan(16 * (80 / 144));
    expect(units).toBeGreaterThanOrEqual(1);
    expect(units).toBeLessThanOrEqual(9.5 * 0.85);
  });

  it('sizes the pad square, less the caption', () => {
    expect(dpadSvgPx(300, 200, 0)).toBe(200);
    expect(dpadSvgPx(200, 300, 0)).toBe(200);
    expect(dpadSvgPx(200, 200, 26)).toBe(174);
    expect(dpadSvgPx(10, 10, 26)).toBe(0);
  });
});

describe('D-pad SVG markup', () => {
  it('emits nine paths, decorative lines and labels', () => {
    const segs = defaultDpadSegments();
    const inner = dpadSvgInner(
      segs.map((s) => ({
        id: s.id,
        fill: '#ff9900',
        label: s.label,
        fontUnits: 5,
        opacity: 1,
      })),
      { showLabels: true, textOnBlock: '#000', background: '#000' },
    );
    expect((inner.match(/<path /g) ?? []).length).toBe(9 + 9);
    expect((inner.match(/<text /g) ?? []).length).toBe(9);
    expect(inner).toContain('OK');
    expect(inner).toContain('▲');
  });

  it('hides labels when asked and carries binding attributes', () => {
    const segs = defaultDpadSegments();
    const inner = dpadSvgInner(
      segs.map((s) => ({
        id: s.id,
        fill: '#ff9900',
        label: s.label,
        fontUnits: 5,
        opacity: s.id === 'up' ? 0.35 : 1,
        bindingAttr:
          s.id === 'up' ? ' data-binding="{&quot;source&quot;:&quot;demo&quot;}"' : '',
      })),
      { showLabels: false, textOnBlock: '#000', background: '#000' },
    );
    expect(inner).not.toContain('<text ');
    expect(inner).toContain('data-binding=');
    expect(inner).toContain('opacity="0.35"');
  });
});

describe('D-pad schema', () => {
  it('round-trips a dpad widget through JSON', () => {
    const doc = dpadDoc();
    const parsed = parseLayoutJson(JSON.stringify(doc));
    const back = parsed.widgets.find((w) => w.type === 'dpad');
    expect(back?.dpadSegments).toHaveLength(9);
    expect(back?.dpadSegments?.find((s) => s.id === 'center')?.active).toBe(true);
    expect(back?.label).toBe('NAV PAD');
  });

  it('keeps a bound segment and its tap action through a round trip', () => {
    const doc = dpadDoc();
    const dpad = doc.widgets[0];
    dpad.dpadSegments![0].binding = {
      source: 'home-assistant',
      path: 'switch.living_deck',
      format: 'word',
    };
    dpad.dpadSegments![0].action = 'light.toggle';
    const parsed = parseLayoutJson(JSON.stringify(doc));
    const seg = parsed.widgets[0].dpadSegments![0];
    expect(seg.binding?.path).toBe('switch.living_deck');
    expect(seg.action).toBe('light.toggle');
  });

  it('rejects an unknown segment id', () => {
    const doc = dpadDoc();
    (doc.widgets[0].dpadSegments![0] as unknown as Record<string, unknown>).id =
      'warp-core';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow();
  });

  it('rejects more than nine segments', () => {
    const doc = dpadDoc();
    doc.widgets[0].dpadSegments = [
      ...defaultDpadSegments(),
      { id: 'up', label: 'EXTRA' },
    ];
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow();
  });
});

describe('D-pad exports', () => {
  it('HTML export renders the pad SVG with the segment paths', () => {
    const html = exportToStandaloneHtml(dpadDoc());
    expect(html).toContain('class="lcars-dpad"');
    expect(html).toContain('viewBox="0 0 80 80"');
    expect(html).toContain(DPAD_SEGMENT_PATHS.center);
    expect(html).toContain('NAV PAD');
  });

  it('HTML export puts a bound segment’s data-binding on its path', () => {
    const doc = dpadDoc();
    doc.widgets[0].dpadSegments![0].binding = {
      source: 'opensolarpi',
      path: 'totals.pv_power_w',
      format: 'number',
    };
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('data-binding=');
    expect(html).toContain('totals.pv_power_w');
  });

  it('YAML export maps onto the LCARdS dpad component', () => {
    const doc = dpadDoc();
    doc.widgets[0].dpadSegments![0].binding = {
      source: 'home-assistant',
      path: 'switch.living_deck',
      format: 'word',
    };
    doc.widgets[0].dpadSegments![0].action = 'light.toggle';
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('type: custom:lcards-button');
    expect(yaml).toContain('component: dpad');
    expect(yaml).toContain('dpad:');
    expect(yaml).toContain('up-left:');
    expect(yaml).toContain('entity: switch.living_deck');
    expect(yaml).toContain('# tap action: light.toggle');
  });
});
