import { describe, expect, it } from 'vitest';
import { LAYOUT_TEMPLATES } from '../data/templates';
import { exportToLcardsYaml, exportToStandaloneHtml } from './exporters';
import {
  GROUP_FRAME_PAD_EIGHTHS,
  canGroupSelection,
  createGroupWidget,
  duplicateGroupWidgets,
  groupChildren,
  groupFrameRect,
  groupIssues,
  groupMoveIds,
  groupOfWidget,
  remapPastedGroupChildren,
} from './groups';
import { parseLayoutJson } from './layoutSchema';
import type { CanvasConfig, LcarsWidget, LayoutDocument } from '../types/lcars';

const config: CanvasConfig = {
  title: 'Test',
  columns: 12,
  rows: 10,
  rowHeight: 60,
  gap: 6,
  themeId: 'picard',
};

function widget(partial: Partial<LcarsWidget> & { id: string }): LcarsWidget {
  return {
    type: 'button',
    col: 1,
    row: 1,
    colSpan: 1,
    rowSpan: 1,
    label: partial.id.toUpperCase(),
    color: 'primary',
    ...partial,
  };
}

/** Two power nodes plus the flow line between them. */
function groupDoc(): LayoutDocument {
  const doc = JSON.parse(
    JSON.stringify(LAYOUT_TEMPLATES[0].document),
  ) as LayoutDocument;
  doc.config = { ...config, targetWidth: 1024 };
  doc.widgets = [
    widget({
      id: 'solar-node',
      type: 'power-node',
      label: 'SOLAR',
      col: 1,
      row: 1,
      colSpan: 3,
      rowSpan: 2,
      color: 'primary',
      powerNodeRole: 'source',
      powerNodeKind: 'solar',
      value: 4820,
      unit: 'W',
    }),
    widget({
      id: 'inverter-node',
      type: 'power-node',
      label: 'INVERTER',
      col: 6,
      row: 1,
      colSpan: 3,
      rowSpan: 2,
      color: 'primary',
      powerNodeRole: 'converter',
      powerNodeKind: 'inverter',
      value: 3580,
      unit: 'W',
    }),
    widget({
      id: 'solar-line',
      type: 'flow-line',
      label: '',
      col: 1,
      row: 1,
      colSpan: 4,
      rowSpan: 2,
      color: 'primary',
      flowLineFrom: 'solar-node',
      flowLineTo: 'inverter-node',
      flowLineFromFace: 'right',
      flowLineToFace: 'left',
    }),
    widget({
      id: 'outside-node',
      type: 'power-node',
      label: 'LOAD',
      col: 10,
      row: 5,
      colSpan: 3,
      rowSpan: 2,
      color: 'primary',
      powerNodeRole: 'sink',
      powerNodeKind: 'load',
      value: 1240,
      unit: 'W',
    }),
  ];
  return doc;
}

function groupWidget(widgets: LcarsWidget[], children: string[]): LcarsWidget {
  return createGroupWidget('power-group', 'POWER', children, widgets, config);
}

describe('groupFrameRect', () => {
  it('is the children bounding box expanded by the frame padding', () => {
    const doc = groupDoc();
    // Solar: cols 1–3, rows 1–2. Inverter: cols 6–8, rows 1–2.
    // Bbox in eighths: col 0–64, row 0–16; padded by 2 eighths.
    const frame = groupFrameRect(
      groupWidget(doc.widgets, ['solar-node', 'inverter-node']),
      doc.widgets,
      config,
    );
    expect(frame).toEqual({
      col: 1,
      row: 1,
      colSpan: 8,
      rowSpan: 2,
      colSpanOff: 4,
      rowSpanOff: 4,
    });
  });

  it('clamps at the canvas edges instead of going negative', () => {
    const doc = groupDoc();
    const frame = groupFrameRect(
      groupWidget(doc.widgets, ['solar-node']),
      doc.widgets,
      config,
    );
    // Solar starts at col 1 / row 1, so the left/top padding clamps.
    expect(frame.col).toBe(1);
    expect(frame.row).toBe(1);
    expect(frame.colSpan).toBe(3);
    expect(frame.colSpanOff).toBe(4);
  });

  it('falls back to the stored rect for an empty group', () => {
    const doc = groupDoc();
    const empty = widget({
      id: 'empty-group',
      type: 'group',
      label: 'EMPTY',
      col: 2,
      row: 3,
      colSpan: 4,
      rowSpan: 2,
      groupChildren: [],
    });
    expect(groupFrameRect(empty, doc.widgets, config)).toEqual({
      col: 2,
      row: 3,
      colSpan: 4,
      rowSpan: 2,
    });
  });

  it('ignores dangling child ids when framing', () => {
    const doc = groupDoc();
    const frame = groupFrameRect(
      groupWidget(doc.widgets, ['solar-node', 'gone']),
      doc.widgets,
      config,
    );
    expect(frame.colSpan).toBe(3);
    expect(frame.colSpanOff).toBe(4);
  });

  it('follows a rectOf that shifts a child (drag preview)', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node', 'inverter-node']);
    // Simulate the solar node dragged one cell right: its display rect
    // is col 2 instead of col 1; the frame must follow it.
    const frame = groupFrameRect(group, doc.widgets, config, (child) =>
      child.id === 'solar-node' ? { ...child, col: 2 } : child,
    );
    // Bbox now starts at col 2 (eighths 8) minus padding 2 = 6 eighths
    // → col 1 + 6/8; ends at inverter right edge (64) + 2 = 66 eighths.
    expect(frame.col).toBe(1);
    expect(frame.colOff).toBe(6);
    expect(frame.colSpan).toBe(7);
    expect(frame.colSpanOff).toBe(4);
  });

  it('keeps sub-grid offsets in the frame', () => {
    const doc = groupDoc();
    doc.widgets[0].colOff = 4; // solar starts half a cell right
    const frame = groupFrameRect(
      groupWidget(doc.widgets, ['solar-node']),
      doc.widgets,
      config,
    );
    expect(frame.colOff).toBe(2); // 4 eighths in, minus 2 padding
  });
});

describe('group membership', () => {
  it('lists existing children in document order', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['inverter-node', 'solar-node']);
    expect(groupChildren(group, doc.widgets).map((w) => w.id)).toEqual([
      'inverter-node',
      'solar-node',
    ]);
  });

  it('warns on dangling, nested and self-referencing children', () => {
    const doc = groupDoc();
    const nested = widget({
      id: 'inner-group',
      type: 'group',
      label: 'INNER',
      col: 1,
      row: 1,
      colSpan: 2,
      rowSpan: 2,
      groupChildren: [],
    });
    const group = groupWidget(doc.widgets, ['gone', 'inner-group']);
    group.groupChildren!.push(group.id);
    expect(groupIssues(group, [...doc.widgets, nested])).toEqual([
      'child gone is missing',
      'child inner-group is a group — nesting is not supported in v1',
      'group contains itself',
    ]);
  });

  it('moves the frame and every child together', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node', 'solar-line']);
    expect(groupMoveIds(group, doc.widgets)).toEqual([
      'power-group',
      'solar-node',
      'solar-line',
    ]);
  });

  it('finds the group a widget belongs to', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node']);
    const widgets = [...doc.widgets, group];
    expect(groupOfWidget('solar-node', widgets)?.id).toBe('power-group');
    expect(groupOfWidget('inverter-node', widgets)).toBeUndefined();
  });
});

describe('canGroupSelection', () => {
  it('accepts two or more ungrouped widgets', () => {
    const doc = groupDoc();
    expect(canGroupSelection(doc.widgets, ['solar-node', 'inverter-node'])).toEqual({
      ok: true,
    });
  });

  it('refuses a single widget', () => {
    const doc = groupDoc();
    expect(canGroupSelection(doc.widgets, ['solar-node']).ok).toBe(false);
  });

  it('refuses a selection containing a group', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node']);
    expect(
      canGroupSelection([...doc.widgets, group], ['solar-node', 'power-group']).ok,
    ).toBe(false);
  });

  it('refuses a widget that is already in a group', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node']);
    expect(
      canGroupSelection([...doc.widgets, group], ['solar-node', 'inverter-node']).ok,
    ).toBe(false);
  });
});

describe('createGroupWidget', () => {
  it('frames the children and records them in selection order', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node', 'inverter-node']);
    expect(group.type).toBe('group');
    expect(group.groupChildren).toEqual(['solar-node', 'inverter-node']);
    expect(group.col).toBe(1);
    expect(group.row).toBe(1);
  });
});

describe('duplicateGroupWidgets', () => {
  it('clones the frame and the children with fresh ids, offset down-right', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node', 'inverter-node']);
    const { clones, newGroupId, newIds } = duplicateGroupWidgets(group, doc.widgets, config);
    expect(clones).toHaveLength(3);
    expect(newIds).toHaveLength(3);
    expect(clones[0].id).toBe(newGroupId);
    expect(clones[0].type).toBe('group');
    // Original frame: cols 1–8, rows 1–2 (padded bbox). The duplicate
    // wants one group-size down-right (col 9, row 3), but an 8-wide
    // frame only fits to col 5 on a 12-column canvas, so the slot
    // clamps there — rows 3–4 are free, so it lands at col 5, row 3.
    const cloneGroup = clones[0];
    expect(cloneGroup.col).toBe(5);
    expect(cloneGroup.row).toBe(3);
    expect(cloneGroup.groupChildren).toHaveLength(2);
    expect(cloneGroup.groupChildren).not.toContain('solar-node');
    // The cloned children keep their relative positions.
    const cloneSolar = clones.find((w) => w.label === 'SOLAR')!;
    const cloneInverter = clones.find((w) => w.label === 'INVERTER')!;
    expect(cloneSolar.col).toBe(5);
    expect(cloneInverter.col).toBe(10);
    expect(cloneSolar.id).toBe(cloneGroup.groupChildren![0]);
    expect(cloneInverter.id).toBe(cloneGroup.groupChildren![1]);
  });

  it('remaps flow-line endpoints that were cloned, keeps outside ends', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node', 'inverter-node', 'solar-line']);
    const { clones } = duplicateGroupWidgets(group, doc.widgets, config);
    const cloneLine = clones.find((w) => w.type === 'flow-line')!;
    const cloneSolar = clones.find((w) => w.label === 'SOLAR')!;
    const cloneInverter = clones.find((w) => w.label === 'INVERTER')!;
    expect(cloneLine.flowLineFrom).toBe(cloneSolar.id);
    expect(cloneLine.flowLineTo).toBe(cloneInverter.id);
  });

  it('leaves a line pointing at an uncloned endpoint alone', () => {
    const doc = groupDoc();
    // Only the solar node and the line are grouped; the inverter stays.
    const group = groupWidget(doc.widgets, ['solar-node', 'solar-line']);
    const { clones } = duplicateGroupWidgets(group, doc.widgets, config);
    const cloneLine = clones.find((w) => w.type === 'flow-line')!;
    const cloneSolar = clones.find((w) => w.label === 'SOLAR')!;
    expect(cloneLine.flowLineFrom).toBe(cloneSolar.id);
    expect(cloneLine.flowLineTo).toBe('inverter-node');
  });
});

describe('remapPastedGroupChildren', () => {
  it('points a pasted group at the pasted clones, drops the rest', () => {
    const idMap = new Map([
      ['power-group', 'group-new'],
      ['solar-node', 'solar-new'],
    ]);
    const clones: LcarsWidget[] = [
      widget({
        id: 'group-new',
        type: 'group',
        label: 'POWER',
        col: 1,
        row: 1,
        colSpan: 8,
        rowSpan: 2,
        groupChildren: ['solar-node', 'inverter-node'],
      }),
      widget({ id: 'solar-new', label: 'SOLAR', col: 1, row: 1, colSpan: 3, rowSpan: 2 }),
    ];
    const remapped = remapPastedGroupChildren(clones, idMap);
    expect(remapped[0].groupChildren).toEqual(['solar-new']);
  });
});

describe('group schema', () => {
  it('keeps a group through a JSON round trip', () => {
    const doc = groupDoc();
    doc.widgets.push(groupWidget(doc.widgets, ['solar-node', 'inverter-node', 'solar-line']));
    const back = parseLayoutJson(JSON.stringify({ ...doc, version: 2 }));
    const group = back.widgets.find((w) => w.type === 'group');
    expect(group?.groupChildren).toEqual(['solar-node', 'inverter-node', 'solar-line']);
  });

  it('still parses a document with no groups at all', () => {
    const doc = groupDoc();
    const back = parseLayoutJson(JSON.stringify({ ...doc, version: 2 }));
    expect(back.widgets.every((w) => w.type !== 'group')).toBe(true);
  });
});

describe('group exporters', () => {
  it('renders the frame with its label and child count in HTML', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node', 'inverter-node']);
    group.showFrameInPreview = true;
    doc.widgets.push(group);
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('class="lcars-group"');
    expect(html).toContain('POWER');
    expect(html).toContain('· 2');
  });

  it('renders a dangling child as a comment, never a crash', () => {
    const doc = groupDoc();
    const group = groupWidget(doc.widgets, ['solar-node']);
    group.showFrameInPreview = true;
    group.groupChildren!.push('gone');
    doc.widgets.push(group);
    const html = exportToStandaloneHtml(doc);
    expect(html).toContain('class="lcars-group"');
    expect(html).toContain('missing child(ren): gone');
  });

  it('emits a group block in YAML with the child ids', () => {
    const doc = groupDoc();
    doc.widgets.push(groupWidget(doc.widgets, ['solar-node', 'inverter-node']));
    const yaml = exportToLcardsYaml(doc);
    expect(yaml).toContain('group:');
    expect(yaml).toContain('children: [solar-node, inverter-node]');
  });
});
