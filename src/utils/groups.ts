import type { CanvasConfig, LcarsWidget } from '../types/lcars';
import {
  clampRect,
  createWidgetId,
  duplicateOffsetSlot,
  mergeRect,
  rectFromEighths,
  rectToEighths,
  shiftRectEighths,
  widgetRect,
  type GridRect,
} from './grid';

/**
 * Group wrapper (mini-plan Phase 3). A group is a first-class widget
 * that holds `children: string[]` (widget ids). Any first-class
 * component — power nodes, flow lines, pill buttons, anything — can
 * be a child.
 *
 * The group's frame is DERIVED, not stored: it is the bounding box of
 * its children, expanded by a quarter-cell of padding, clamped to the
 * canvas. That makes the two Phase 3 proofs fall out of the geometry
 * instead of needing sync code — drag the group and every child moves
 * with it (the group drag passes the child id list to onMoveWidgets);
 * drag a child inside and the frame follows, because the frame is
 * recomputed from the children's live rects on every render. The
 * group's own stored col/row is only the fallback for an empty group.
 *
 * v1 limits (plan §C, open decisions): no nesting — a group cannot
 * contain a group — and no collapse. Both are enforced here, not
 * silently allowed: nesting is a validation warning, and grouping
 * refuses a selection that contains a group or an already-grouped
 * widget.
 *
 * Overlap/dangling behaviour stays warnings-only, as everywhere else:
 * a missing child id warns in the Inspector, never an error.
 */

/** Padding around the children, in sub-grid eighths (2/8 = a quarter cell). */
export const GROUP_FRAME_PAD_EIGHTHS = 2;

/** The widgets a group actually contains, in document order. Dangling
 *  ids (no such widget) are skipped — see groupIssues. */
export function groupChildren(
  group: LcarsWidget,
  widgets: LcarsWidget[],
): LcarsWidget[] {
  const byId = new Map(widgets.map((w) => [w.id, w]));
  const out: LcarsWidget[] = [];
  for (const id of group.groupChildren ?? []) {
    const child = byId.get(id);
    if (child) out.push(child);
  }
  return out;
}

/**
 * Warnings about a group's membership — dangling ids, a nested group,
 * a group containing itself. Empty `groupChildren` is not an issue:
 * an empty group is just a frame waiting for an Ungroup.
 */
export function groupIssues(group: LcarsWidget, widgets: LcarsWidget[]): string[] {
  const issues: string[] = [];
  const byId = new Map(widgets.map((w) => [w.id, w]));
  for (const id of group.groupChildren ?? []) {
    if (id === group.id) {
      issues.push('group contains itself');
      continue;
    }
    const child = byId.get(id);
    if (!child) {
      issues.push(`child ${id} is missing`);
    } else if (child.type === 'group') {
      issues.push(`child ${id} is a group — nesting is not supported in v1`);
    }
  }
  return issues;
}

/**
 * The group's frame rect: the children's bounding box, expanded by
 * GROUP_FRAME_PAD_EIGHTHS on every side, clamped to the canvas. With
 * no (resolvable) children the stored rect is the frame, so an empty
 * group still renders where it was left.
 *
 * `rectOf` maps a child widget to the rect its frame should follow —
 * the stored rect by default, the live display rect (drag preview
 * included) on the canvas, so the frame follows a child mid-drag.
 * Children that are themselves groups are always measured by their
 * stored rect: v1 has no nesting, so a nested group is invalid data
 * and must not recurse.
 */
export function groupFrameRect(
  group: LcarsWidget,
  widgets: LcarsWidget[],
  config: CanvasConfig,
  rectOf: (w: LcarsWidget) => GridRect = widgetRect,
): GridRect {
  const children = groupChildren(group, widgets);
  if (children.length === 0) return widgetRect(group);
  let minCol8 = Infinity;
  let minRow8 = Infinity;
  let maxCol8 = -Infinity;
  let maxRow8 = -Infinity;
  for (const child of children) {
    const r = child.type === 'group' ? widgetRect(child) : rectOf(child);
    const e = rectToEighths(r);
    minCol8 = Math.min(minCol8, e.col8);
    minRow8 = Math.min(minRow8, e.row8);
    maxCol8 = Math.max(maxCol8, e.col8 + e.colSpan8);
    maxRow8 = Math.max(maxRow8, e.row8 + e.rowSpan8);
  }
  const pad = GROUP_FRAME_PAD_EIGHTHS;
  return clampRect(
    rectFromEighths({
      col8: minCol8 - pad,
      row8: minRow8 - pad,
      colSpan8: maxCol8 - minCol8 + pad * 2,
      rowSpan8: maxRow8 - minRow8 + pad * 2,
    }),
    config,
  );
}

/** Every widget that moves when the group is dragged: the group frame
 *  itself plus its existing children. */
export function groupMoveIds(group: LcarsWidget, widgets: LcarsWidget[]): string[] {
  return [group.id, ...groupChildren(group, widgets).map((w) => w.id)];
}

/** The group containing a widget, if any (first match — a widget
 *  belongs to at most one group in v1). */
export function groupOfWidget(
  widgetId: string,
  widgets: LcarsWidget[],
): LcarsWidget | undefined {
  return widgets.find(
    (w) => w.type === 'group' && (w.groupChildren ?? []).includes(widgetId),
  );
}

/** Whether a selection can become a group — and why not, when it
 *  can't. The Inspector disables the Group button on a `false` and
 *  shows the reason, so there is no error path to hit at runtime. */
export function canGroupSelection(
  widgets: LcarsWidget[],
  ids: string[],
): { ok: true } | { ok: false; reason: string } {
  if (ids.length < 2) {
    return { ok: false, reason: 'Select at least two widgets to group.' };
  }
  const byId = new Map(widgets.map((w) => [w.id, w]));
  for (const id of ids) {
    const w = byId.get(id);
    if (!w) continue;
    if (w.type === 'group') {
      return { ok: false, reason: 'Groups cannot contain groups in v1.' };
    }
    const parent = groupOfWidget(id, widgets);
    if (parent) {
      return {
        ok: false,
        reason: `"${w.label || w.type}" is already in "${parent.label || 'a group'}" — ungroup it first.`,
      };
    }
  }
  return { ok: true };
}

/** Build a group widget for a selection. The frame comes from the
 *  children's bounding box, so it hugs them from the start. */
export function createGroupWidget(
  id: string,
  label: string,
  children: string[],
  widgets: LcarsWidget[],
  config: CanvasConfig,
): LcarsWidget {
  const group: LcarsWidget = {
    id,
    type: 'group',
    col: 1,
    row: 1,
    colSpan: 1,
    rowSpan: 1,
    label,
    color: 'primary',
    groupChildren: [...children],
  };
  return mergeRect(group, groupFrameRect(group, widgets, config));
}

/**
 * Duplicate a group and everything in it: the frame plus all children
 * get fresh ids, placed one group-size down-right (or the first open
 * slot). Flow lines cloned with the group keep working — an endpoint
 * that was also cloned is remapped to the clone; an endpoint outside
 * the group still points at the original, so a line from a cloned
 * node to an uncloned one stays connected.
 */
export function duplicateGroupWidgets(
  group: LcarsWidget,
  widgets: LcarsWidget[],
  config: CanvasConfig,
): { clones: LcarsWidget[]; newGroupId: string; newIds: string[] } {
  const children = groupChildren(group, widgets);
  const frame = groupFrameRect(group, widgets, config);
  const slot = duplicateOffsetSlot(widgets, { ...group, ...frame }, config);
  const slot8 = rectToEighths({ ...frame, col: slot.col, row: slot.row });
  const frame8 = rectToEighths(frame);
  const dCol8 = slot8.col8 - frame8.col8;
  const dRow8 = slot8.row8 - frame8.row8;

  const idMap = new Map<string, string>();
  const newGroupId = createWidgetId('group');
  idMap.set(group.id, newGroupId);
  for (const child of children) {
    idMap.set(child.id, createWidgetId(child.type));
  }

  const clones: LcarsWidget[] = [];
  const newIds: string[] = [newGroupId];
  const cloneGroup: LcarsWidget = {
    ...JSON.parse(JSON.stringify(group)),
    id: newGroupId,
    groupChildren: children.map((c) => idMap.get(c.id)!),
  };
  clones.push(mergeRect(cloneGroup, shiftRectEighths(frame, dCol8, dRow8)));
  for (const child of children) {
    const clone: LcarsWidget = {
      ...JSON.parse(JSON.stringify(child)),
      id: idMap.get(child.id)!,
    };
    // A cloned flow line follows its endpoints: remap the ends that
    // were cloned with the group, leave outside ends pointing at the
    // originals.
    if (clone.type === 'flow-line') {
      if (clone.flowLineFrom && idMap.has(clone.flowLineFrom)) {
        clone.flowLineFrom = idMap.get(clone.flowLineFrom);
      }
      if (clone.flowLineTo && idMap.has(clone.flowLineTo)) {
        clone.flowLineTo = idMap.get(clone.flowLineTo);
      }
    }
    clones.push(mergeRect(clone, shiftRectEighths(clone, dCol8, dRow8)));
    newIds.push(clone.id);
  }
  return { clones, newGroupId, newIds };
}

/**
 * Paste remap for groups: when a copied set is pasted, every widget
 * gets a fresh id, so a pasted group's `groupChildren` must point at
 * the pasted clones, not the originals. Children that were not in the
 * pasted set are dropped (the group warns about them, never errors).
 */
export function remapPastedGroupChildren(
  clones: LcarsWidget[],
  idMap: Map<string, string>,
): LcarsWidget[] {
  return clones.map((w) => {
    if (w.type !== 'group' || !w.groupChildren) return w;
    return {
      ...w,
      groupChildren: w.groupChildren.filter((id) => idMap.has(id)).map((id) => idMap.get(id)!),
    };
  });
}
