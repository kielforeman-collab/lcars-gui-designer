import { describe, expect, it } from 'vitest';
import { LcarsWidgetRenderer } from '../components/lcars/LcarsWidgetRenderer';
import { LCARS_THEMES } from '../data/themes';
import type { LayoutDocument, LcarsWidget } from '../types/lcars';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import { parseLayoutJson } from './layoutSchema';

/**
 * Group frame preview toggle: the group's dotted frame + label tab
 * are an editing aid. Off by default they stay out of Live Preview
 * and exports; the editor canvas always shows the frame.
 */

function groupDoc(showFrameInPreview?: boolean): LayoutDocument {
  const group: LcarsWidget = {
    id: 'g1',
    type: 'group',
    col: 1,
    row: 1,
    colSpan: 4,
    rowSpan: 2,
    label: 'POWER',
    color: 'primary',
    groupChildren: ['c1', 'c2'],
    ...(showFrameInPreview != null ? { showFrameInPreview } : {}),
  };
  const child = (id: string, col: number): LcarsWidget => ({
    id,
    type: 'button',
    col,
    row: 1,
    colSpan: 1,
    rowSpan: 1,
    label: id === 'c1' ? 'SOLAR' : 'BATTERY',
    color: 'primary',
  });
  return {
    version: 2,
    config: {
      title: 'Test',
      columns: 12,
      rows: 10,
      rowHeight: 50,
      gap: 6,
      themeId: 'picard',
    },
    widgets: [group, child('c1', 1), child('c2', 2)],
  };
}

describe('group frame in HTML export', () => {
  it('is hidden by default (flag unset)', () => {
    const html = exportToStandaloneHtml(groupDoc());
    // NB: the stylesheet itself contains `.lcars-group`, so assert on
    // the rendered frame element, not the class name substring.
    expect(html).not.toContain('class="lcars-group"');
    expect(html).not.toContain('POWER');
    // The children still export — only the frame is hidden.
    expect(html).toContain('SOLAR');
    expect(html).toContain('BATTERY');
  });

  it('is hidden when explicitly false', () => {
    const html = exportToStandaloneHtml(groupDoc(false));
    expect(html).not.toContain('class="lcars-group"');
  });

  it('renders when opted in', () => {
    const html = exportToStandaloneHtml(groupDoc(true));
    expect(html).toContain('class="lcars-group"');
    expect(html).toContain('POWER');
    expect(html).toContain('· 2');
  });
});

describe('group frame in YAML export', () => {
  it('omits the flag by default', () => {
    expect(exportToLcardsYaml(groupDoc())).not.toContain('show_frame_in_preview');
  });

  it('emits the flag when opted in', () => {
    expect(exportToLcardsYaml(groupDoc(true))).toContain('show_frame_in_preview: true');
  });
});

describe('group frame flag in the schema', () => {
  it('survives a JSON round trip', () => {
    const doc = parseLayoutJson(JSON.stringify(groupDoc(true)));
    const group = doc.widgets.find((w) => w.type === 'group');
    expect(group?.showFrameInPreview).toBe(true);
  });

  it('is optional — old documents without it still parse', () => {
    const doc = parseLayoutJson(JSON.stringify(groupDoc()));
    const group = doc.widgets.find((w) => w.type === 'group');
    expect(group?.showFrameInPreview).toBeUndefined();
  });
});

describe('group frame in the canvas renderer', () => {
  const theme = LCARS_THEMES.picard;
  const render = (showFrameInPreview: boolean | undefined, isPreview: boolean) => {
    const group: LcarsWidget = {
      id: 'g1',
      type: 'group',
      col: 1,
      row: 1,
      colSpan: 4,
      rowSpan: 2,
      label: 'POWER',
      color: 'primary',
      groupChildren: ['c1', 'c2'],
      ...(showFrameInPreview != null ? { showFrameInPreview } : {}),
    };
    return LcarsWidgetRenderer({
      widget: group,
      theme,
      isPreview,
      onUpdateWidget: () => {},
      onPlayTone: () => {},
    });
  };

  it('renders nothing in preview by default', () => {
    expect(render(undefined, true)).toBeNull();
  });

  it('renders nothing in preview when explicitly false', () => {
    expect(render(false, true)).toBeNull();
  });

  it('renders in preview when opted in', () => {
    expect(render(true, true)).not.toBeNull();
  });

  it('always renders in the editor, flag or not', () => {
    expect(render(undefined, false)).not.toBeNull();
    expect(render(false, false)).not.toBeNull();
    expect(render(true, false)).not.toBeNull();
  });
});
