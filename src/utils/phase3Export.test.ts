import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES } from '../data/templates';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { parseLayoutJson } from './layoutSchema';
import type { LayoutDocument } from '../types/lcars';

/**
 * Phase 3 export + schema checks: the new widgets must survive a
 * save → export round trip without silently dropping their fields, and
 * the Power Flow Dashboard template must validate as a v2 document.
 */
function phase3Doc(): LayoutDocument {
  const tpl = LAYOUT_TEMPLATES.find((t) => t.id === 'power-flow-dashboard');
  if (!tpl) throw new Error('power-flow-dashboard template missing');
  return JSON.parse(JSON.stringify(tpl.document)) as LayoutDocument;
}

describe('Phase 3 schema', () => {
  it('parses the Power Flow Dashboard template as a valid v2 document', () => {
    const doc = parseLayoutJson(JSON.stringify(phase3Doc()));
    expect(doc.version).toBe(2);
    expect(doc.widgets.map((w) => w.type)).toContain('power-flow');
    expect(doc.widgets.map((w) => w.type)).toContain('hero-readout');
    expect(doc.widgets.map((w) => w.type)).toContain('status-strip');
  });

  it('rejects a power-flow node positioned outside 0–1', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.nodes![0].x = 1.5;
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow();
  });

  it('rejects a status strip with more than 4 items', () => {
    const doc = phase3Doc();
    const strip = doc.widgets.find((w) => w.type === 'status-strip');
    strip!.stripItems = Array.from({ length: 5 }, (_, i) => ({
      id: `s${i}`,
      label: 'X',
      value: 'Y',
      status: 'nominal' as const,
      color: 'ice' as const,
    }));
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow();
  });

  it('rejects an unknown power-flow node kind', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    (pf!.nodes![0] as unknown as Record<string, unknown>).kind = 'warp-core';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow();
  });

  it('keeps the new power-flow fields through a JSON round trip', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowWidthExtra = 2;
    pf!.flowAlternateColors = false;
    pf!.stringGraphs = true;
    pf!.hiddenStrings = [3];
    pf!.nodes!.find((n) => n.kind === 'inverter')!.model = 'RX-12K';
    const parsed = parseLayoutJson(JSON.stringify(doc));
    const back = parsed.widgets.find((w) => w.type === 'power-flow');
    expect(back?.flowWidthExtra).toBe(2);
    expect(back?.flowAlternateColors).toBe(false);
    expect(back?.stringGraphs).toBe(true);
    expect(back?.hiddenStrings).toEqual([3]);
    expect(back?.nodes?.find((n) => n.kind === 'inverter')?.model).toBe('RX-12K');
  });

  it('rejects an out-of-range flow width', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowWidthExtra = 33;
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow();
  });

  it('accepts the max flow width of 32 through a JSON round trip', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowWidthExtra = 32;
    const back = parseLayoutJson(JSON.stringify(doc)).widgets.find((w) => w.type === 'power-flow');
    expect(back?.flowWidthExtra).toBe(32);
  });

  it('keeps show arrow through a JSON round trip, defaulting to on', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    // Unset in old documents: the arrow still draws (default on).
    const back = parseLayoutJson(JSON.stringify(doc)).widgets.find((w) => w.type === 'power-flow');
    expect(back?.flowShowArrow).toBeUndefined();
    pf!.flowShowArrow = false;
    const backOff = parseLayoutJson(JSON.stringify(doc)).widgets.find((w) => w.type === 'power-flow');
    expect(backOff?.flowShowArrow).toBe(false);
  });
});

describe('Phase 3 HTML export', () => {
  it('renders the power-flow diagram as SVG with nodes, edges and values', () => {
    const html = exportToStandaloneHtml(phase3Doc());
    expect(html).toContain('lcars-power-flow');
    expect(html).toContain('SOLAR ARRAY');
    expect(html).toContain('BATTERY BANK');
    expect(html).toContain('GENERATOR');
    expect(html).toContain('4.82 kW');
    expect(html).toContain('0 W');
    expect(html).toContain('STANDBY');
    // The animation is SMIL now (one animate per animated edge, with a
    // per-edge period), not the old CSS class: solar→inverter 4820 W
    // → 6.8 px line → 7/14 dashes, 21 px period.
    expect(html).toContain('stroke-dasharray="7 14"');
    expect(html).toContain('to="-21"');
    // inverter→home/battery 3580 W → 6.3 px line → 6/12 dashes.
    expect(html).toContain('stroke-dasharray="6 12"');
    expect(html).toContain('to="-18"');
    expect(html).toContain('<animate attributeName="stroke-dashoffset"');
    expect(html).not.toContain('lcars-flow-dash');
    // No silent drops: node data must appear, not "undefined".
    expect(html).not.toContain('undefined');
  });

  it('scales each power-flow arrowhead with its own edge width', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowWidthExtra = 32;
    const html = exportToStandaloneHtml(doc);
    // One marker per edge (not per node): the inverter feeds two edges,
    // and each arrowhead tracks its own edge's width.
    // solar→inverter, 4820 W → 38.8 px line → 103 px arrow.
    expect(html).toMatch(/id="pf-arrow-pf-diagram-solar-inverter"[^>]*markerWidth="103"/);
    // generator→inverter, 0 W → 35 px line → 92 px arrow.
    expect(html).toMatch(/id="pf-arrow-pf-diagram-generator-inverter"[^>]*markerWidth="92"/);
    // inverter→home and inverter→battery share the from-node but get
    // their own markers: 3580 W → 38.3 px line → 102 px arrow each.
    expect(html).toMatch(/id="pf-arrow-pf-diagram-inverter-home"[^>]*markerWidth="102"/);
    expect(html).toMatch(/id="pf-arrow-pf-diagram-inverter-battery"[^>]*markerWidth="102"/);
  });

  it('scales the dash pattern with the edge width at +32 px extra', () => {
    // 4820 W, +32 extra → 38.8 px line → 39/78 dashes, 117 px period,
    // so the round caps can no longer close the gaps and the animation
    // stays visible at the max width.
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowWidthExtra = 32;
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('stroke-dasharray="39 78"');
    expect(html).toContain('to="-117"');
  });

  it('omits all arrowheads when show arrow is off', () => {
    // The scaled-up arrow can look odd at big widths — off means clean
    // lines: no markers, no marker-end, but the diagram still draws.
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowShowArrow = false;
    pf!.flowWidthExtra = 32;
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('lcars-power-flow');
    expect(html).not.toContain('pf-arrow-');
    expect(html).not.toContain('marker-end');
    expect(html).not.toContain('markerWidth');
  });

  it('renders the taller inverter node with spec lines and the solar string bars', () => {
    const html = exportToStandaloneHtml(phase3Doc());
    // Inverter nameplate ratings from the model spec.
    expect(html).toContain('OUT 11.4 kW');
    expect(html).toContain('BATT 228 A');
    // Per-string bars: one per MPPT string, each with its own power.
    expect(html).toContain('S1');
    expect(html).toContain('S4');
    expect(html).toContain('2.68 kW');
    expect(html).toContain('2.54 kW');
    // Alternating dashes: each animated edge draws its alt-colour
    // overlay as well as the solid base line — one SMIL animate per
    // animated edge (solar→inverter, inverter→home, inverter→battery).
    const dashUses = html.split('<animate attributeName="stroke-dashoffset"').length - 1;
    expect(dashUses).toBe(3);
  });

  it('renders the hero readout at 64 px with its unit and direction', () => {
    const html = exportToStandaloneHtml(phase3Doc());
    expect(html).toContain('lcars-hero-val');
    expect(html).toContain('CHARGING');
  });

  it('renders the status strip with its items and a live clock hook', () => {
    const html = exportToStandaloneHtml(phase3Doc());
    expect(html).toContain('lcars-status-strip');
    expect(html).toContain('SYSTEM');
    expect(html).toContain('lcars-clock-time');
  });
});

describe('Phase 3 YAML export', () => {
  it('emits the power-flow nodes/edges and strip items explicitly', () => {
    const yaml = exportToLcardsYaml(phase3Doc());
    expect(yaml).toContain('custom:lcards-power-flow');
    expect(yaml).toContain('power_flow:');
    expect(yaml).toContain('kind: solar');
    expect(yaml).toContain('kind: generator');
    expect(yaml).toContain('from: solar');
    expect(yaml).toContain('to: inverter');
    expect(yaml).toContain('model: "RX-12K"');
    expect(yaml).toContain('strip:');
    expect(yaml).toContain('show_clock: true');
    expect(yaml).not.toContain('undefined');
  });

  it('emits the flow-line and string-graph settings when set', () => {
    const doc = phase3Doc();
    const pf = doc.widgets.find((w) => w.type === 'power-flow');
    pf!.flowWidthExtra = 2;
    pf!.flowAlternateColors = false;
    pf!.stringGraphs = true;
    pf!.hiddenStrings = [3];
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('flow_width_extra_px: 2');
    expect(yaml).toContain('flow_alternate_colors: false');
    expect(yaml).toContain('string_graphs: true');
    expect(yaml).toContain('hidden_strings: [3]');
  });
});
