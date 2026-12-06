import { describe, expect, it } from 'vitest';
import {
  LINE_CHART_POINT_COUNT,
  demoPercentValues,
  demoSeriesValues,
  formatChartLegendValue,
  formatChartValue,
  lineChartDomain,
  lineChartGeometry,
  lineChartSeriesFormat,
  lineChartSeriesValues,
  lineChartStats,
  lineChartTicks,
  lineChartValueY,
  rollSeriesValues,
} from './lineChart';
import type { LayoutDocument, LineChartSeries } from '../types/lcars';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { LayoutImportError, parseLayoutJson } from './layoutSchema';

const series = (over: Partial<LineChartSeries> = {}): LineChartSeries => ({
  id: 's1',
  label: 'PV',
  color: 'primary',
  ...over,
});

describe('demo series values', () => {
  it('generates 24 points by default', () => {
    expect(demoSeriesValues(0)).toHaveLength(LINE_CHART_POINT_COUNT);
    expect(demoSeriesValues(1)).toHaveLength(LINE_CHART_POINT_COUNT);
  });

  it('is deterministic for the same index', () => {
    expect(demoSeriesValues(0)).toEqual(demoSeriesValues(0));
    expect(demoSeriesValues(1)).toEqual(demoSeriesValues(1));
  });

  it('peaks the solar curve at 10.40 kW at both ends (yesterday midday → now)', () => {
    const values = demoSeriesValues(0);
    expect(Math.max(...values)).toBeCloseTo(10.4, 1);
    // The 24 h window ends now (midday), so the latest point is the
    // demo snapshot value, not a midnight zero.
    expect(values[0]).toBeCloseTo(10.4, 1);
    expect(values[values.length - 1]).toBeCloseTo(10.4, 1);
    // Overnight, in the middle of the window, it dips to ~0.
    expect(values[11]).toBeLessThan(1);
    expect(values[12]).toBeLessThan(1);
  });

  it('keeps the load curve positive and around 3.2 kW', () => {
    const values = demoSeriesValues(1);
    expect(Math.min(...values)).toBeGreaterThan(0);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    expect(mean).toBeGreaterThan(1.5);
    expect(mean).toBeLessThan(4);
  });

  it('falls back to the generated curve when a series stores no values', () => {
    expect(lineChartSeriesValues(series(), 0)).toEqual(demoSeriesValues(0));
    expect(lineChartSeriesValues(series({ values: [] }), 1)).toEqual(demoSeriesValues(1));
  });

  it('uses stored values when present', () => {
    expect(lineChartSeriesValues(series({ values: [1, 2, 3] }), 0)).toEqual([1, 2, 3]);
  });

  it('gives a percent-bound series a percent curve, not a power bell', () => {
    const s = series({
      binding: { source: 'opensolarpi', path: 'battery.soc_percent', format: 'percent' },
    });
    expect(lineChartSeriesFormat(s)).toBe('percent');
    const values = lineChartSeriesValues(s, 0);
    expect(values).toEqual(demoPercentValues(0));
    expect(Math.min(...values)).toBeGreaterThan(70);
    expect(Math.max(...values)).toBeLessThan(80);
  });
});

describe('legend formatting (display-unit values)', () => {
  it('does not re-apply the binding scale to an already-scaled value', () => {
    // 10.4 kW displayed with a W→kW binding must stay 10.40 kW,
    // not become 0.01 kW (the double-scale bug).
    expect(
      formatChartLegendValue(10.4, {
        source: 'opensolarpi',
        path: 'totals.pv_power_w',
        unit: 'kW',
        decimals: 2,
        scale: 0.001,
      }),
    ).toBe('10.40 kW');
  });

  it('formats a percent binding without a unit', () => {
    expect(
      formatChartLegendValue(75.2, {
        source: 'opensolarpi',
        path: 'battery.soc_percent',
        format: 'percent',
      }),
    ).toBe('75%');
  });

  it('trims trailing zeros without a binding', () => {
    expect(formatChartLegendValue(10.4)).toBe('10.4');
  });
});

describe('rolling live history', () => {
  it('appends the live value and keeps the window at 24 points', () => {
    const base = demoSeriesValues(0);
    const rolled = rollSeriesValues(base, 9.9);
    expect(rolled).toHaveLength(LINE_CHART_POINT_COUNT);
    expect(rolled[rolled.length - 1]).toBe(9.9);
    expect(rolled[0]).toBe(base[1]);
  });

  it('grows a short history up to the window', () => {
    expect(rollSeriesValues([1, 2], 3)).toEqual([1, 2, 3]);
  });

  it('handles a maxPoints of 1', () => {
    expect(rollSeriesValues([1, 2, 3], 9, 1)).toEqual([9]);
  });
});

describe('domain', () => {
  it('pads the range 10% on both ends', () => {
    expect(lineChartDomain([[0, 10]])).toEqual({ min: -1, max: 11 });
  });

  it('combines several series', () => {
    expect(lineChartDomain([[2, 4], [0, 10]])).toEqual({ min: -1, max: 11 });
  });

  it('gives a flat series a ±1 band', () => {
    expect(lineChartDomain([[5, 5, 5]])).toEqual({ min: 4, max: 6 });
  });

  it('falls back to 0–1 when there are no finite values', () => {
    expect(lineChartDomain([[]])).toEqual({ min: 0, max: 1 });
    expect(lineChartDomain([[NaN, Infinity]])).toEqual({ min: 0, max: 1 });
  });
});

describe('geometry', () => {
  it('maps values into the plot area (left pad 36, top pad 8, bottom pad 20)', () => {
    const { points, line } = lineChartGeometry([0, 10], 200, 100, { min: 0, max: 10 });
    // First point: left edge, bottom of the plot (value = min):
    // top pad 8 + plot height 72 = 80.
    expect(points[0]).toEqual({ x: 36, y: 80 });
    // Last point: right edge, top of the plot (value = max).
    expect(points[1]).toEqual({ x: 192, y: 8 });
    expect(line).toBe('36,80 192,8');
  });

  it('builds an area path that closes along the baseline', () => {
    const { area } = lineChartGeometry([0, 10], 200, 100, { min: 0, max: 10 });
    expect(area).toBe('M 36 80 L 36 80 L 192 8 L 192 80 Z');
  });

  it('centres a single point', () => {
    const { points } = lineChartGeometry([5], 200, 100, { min: 0, max: 10 });
    expect(points).toHaveLength(1);
    expect(points[0].x).toBe(114);
    expect(points[0].y).toBe(44);
  });

  it('returns empty paths for no values', () => {
    const { line, area, points } = lineChartGeometry([], 200, 100, { min: 0, max: 10 });
    expect(line).toBe('');
    expect(area).toBe('');
    expect(points).toEqual([]);
  });
});

describe('stats', () => {
  it('reports min / max / last', () => {
    expect(lineChartStats([3, 1, 4, 1, 5])).toEqual({ min: 1, max: 5, last: 5 });
  });

  it('handles an empty series', () => {
    expect(lineChartStats([])).toEqual({ min: 0, max: 0, last: 0 });
  });
});

describe('value Y mapping', () => {
  it('maps domain min/max to the plot edges', () => {
    expect(lineChartValueY(0, 100, { min: 0, max: 10 })).toBe(80);
    expect(lineChartValueY(10, 100, { min: 0, max: 10 })).toBe(8);
    expect(lineChartValueY(5, 100, { min: 0, max: 10 })).toBe(44);
  });
});

describe('time ticks', () => {
  it('labels start / mid / end of a 24 h range', () => {
    const now = new Date('2026-12-05T12:00:00').getTime();
    const ticks = lineChartTicks('24h', now);
    expect(ticks.end).toBe('12:00');
    expect(ticks.start).toBe('12:00');
    expect(ticks.mid).toBe('00:00');
  });

  it('labels a 7 d range with dates', () => {
    const now = new Date('2026-12-05T12:00:00').getTime();
    const ticks = lineChartTicks('7d', now);
    expect(ticks.end).toBe('Dec 5');
    expect(ticks.start).toBe('Nov 28');
  });

  it('labels a 1 h range in minutes', () => {
    const now = new Date('2026-12-05T12:30:00').getTime();
    const ticks = lineChartTicks('1h', now);
    expect(ticks.start).toBe('11:30');
    expect(ticks.mid).toBe('12:00');
    expect(ticks.end).toBe('12:30');
  });
});

describe('value formatting', () => {
  it('trims trailing zeros without a binding', () => {
    expect(formatChartValue(10.4)).toBe('10.4');
    expect(formatChartValue(3)).toBe('3');
    expect(formatChartValue(2.345)).toBe('2.35');
  });

  it('uses the binding format when bound', () => {
    expect(
      formatChartValue(10.4, { source: 'opensolarpi', path: 'totals.pv_power_w', unit: 'kW', decimals: 2, scale: 0.001 }),
    ).toBe('0.01 kW');
  });
});

function chartDoc(): LayoutDocument {
  return {
    version: 2,
    config: {
      title: 'Line Chart Test',
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'classic',
    },
    widgets: [
      {
        id: 'c1',
        type: 'line-chart',
        col: 1,
        row: 1,
        colSpan: 6,
        rowSpan: 3,
        label: 'SOLAR PRODUCTION',
        color: 'primary',
        chartSeries: [
          { id: 'pv', label: 'PV', color: 'primary' },
          {
            id: 'home',
            label: 'HOME',
            color: 'info',
            binding: { source: 'home-assistant', path: 'sensor.home_power', format: 'number', unit: 'kW', decimals: 2, scale: 0.001 },
          },
        ],
        chartTimeRange: '24h',
        chartShowArea: true,
        chartShowMinMax: true,
      },
    ],
  };
}

describe('line-chart schema (§3.5)', () => {
  it('keeps series, range and toggles through a JSON round trip', () => {
    const parsed = parseLayoutJson(JSON.stringify(chartDoc()));
    const w = parsed.widgets[0];
    expect(w.type).toBe('line-chart');
    expect(w.chartTimeRange).toBe('24h');
    expect(w.chartShowArea).toBe(true);
    expect(w.chartShowMinMax).toBe(true);
    expect(w.chartSeries).toHaveLength(2);
    expect(w.chartSeries?.[0].label).toBe('PV');
    expect(w.chartSeries?.[1].binding?.path).toBe('sensor.home_power');
  });

  it('rejects an unknown time range', () => {
    const doc = chartDoc();
    (doc.widgets[0] as unknown as Record<string, unknown>).chartTimeRange = '2w';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });

  it('rejects more than 4 series', () => {
    const doc = chartDoc();
    doc.widgets[0].chartSeries = Array.from({ length: 5 }, (_, i) => ({
      id: `s${i}`,
      label: `S${i}`,
      color: 'primary',
    }));
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });

  it('rejects an unknown series color', () => {
    const doc = chartDoc();
    (doc.widgets[0].chartSeries as unknown as Array<Record<string, unknown>>)[0].color =
      'hot-pink';
    expect(() => parseLayoutJson(JSON.stringify(doc))).toThrow(LayoutImportError);
  });
});

describe('line-chart HTML export', () => {
  it('renders the chart SVG with line, area, legend values and axis labels', () => {
    const html = exportToStandaloneHtml(chartDoc());
    expect(html).toContain('SOLAR PRODUCTION');
    expect(html).toContain('24H');
    // Two series → two polylines, one area path (area on).
    expect(html.split('<polyline').length - 1).toBe(2);
    expect(html).toContain('fill-opacity="0.15"');
    // Legend shows the latest demo value of each series. The demo
    // window ends now (midday): PV 10.4, HOME 3.20 kW (bound, so the
    // binding's decimals + unit apply, without re-scaling).
    expect(html).toContain('>10.4<');
    expect(html).toContain('3.20 kW');
    // Y-axis max label: domain max is 10.4 + 10% of the 10.27 span = 11.43.
    expect(html).toContain('>11.43<');
    // Bound series carries its binding for downstream tooling.
    expect(html).toContain('data-binding="{&quot;source&quot;:&quot;home-assistant&quot;');
  });

  it('omits the area path when show area is off', () => {
    const doc = chartDoc();
    doc.widgets[0].chartShowArea = false;
    const html = exportToStandaloneHtml(doc);
    expect(html).not.toContain('fill-opacity="0.15"');
    expect(html.split('<polyline').length - 1).toBe(2);
  });
});

describe('line-chart YAML export', () => {
  it('emits an explicit line_chart block with series and HA entities', () => {
    const yaml = exportToLcardsYaml(chartDoc());
    expect(yaml).toContain('type: custom:lcards-graph');
    expect(yaml).toContain('line_chart:');
    expect(yaml).toContain('time_range: 24h');
    expect(yaml).toContain('show_area: true');
    expect(yaml).toContain('show_min_max: true');
    expect(yaml).toContain('label: "PV"');
    expect(yaml).toContain('entity: sensor.home_power');
  });
});
