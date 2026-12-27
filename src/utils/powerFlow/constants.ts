import type {
  LcarsColorToken,
  LcarsWidget,
  PowerFlowNodeKind,
  PowerFlowNodeState,
} from '../../types/lcars';

/**
 * Power-flow constants, node-kind palettes, inverter nameplate specs, and
 * generic power-node role presets.
 */

// ---------------------------------------------------------------------------
// Node kinds
// ---------------------------------------------------------------------------

/** One fixed colour token per node kind, everywhere (§3.1). */
export const POWER_FLOW_KIND_COLORS: Record<PowerFlowNodeKind, LcarsColorToken> = {
  solar: 'primary', // orange — the source of the flow
  battery: 'ice', // pale blue — stored energy
  inverter: 'info', // blue — conversion centre
  generator: 'highlight', // barley — backup source
  load: 'secondary', // violet — what is consumed
  grid: 'muted', // subdued — the external connection
};

export const POWER_FLOW_KIND_LABELS: Record<PowerFlowNodeKind, string> = {
  solar: 'Solar',
  battery: 'Battery',
  inverter: 'Inverter',
  generator: 'Generator',
  load: 'Load',
  grid: 'Grid',
};

/**
 * Second colour for the animated dashes: while a flow is animating, the
 * dash segments alternate between the kind colour (the solid base line)
 * and this token (the moving dashed overlay), so the animation reads as
 * moving segments rather than a single-colour march. Per-kind colours
 * themselves are unchanged.
 */
export const POWER_FLOW_KIND_ALT_COLORS: Record<PowerFlowNodeKind, LcarsColorToken> = {
  solar: 'highlight', // orange base, barley dashes
  battery: 'info', // pale blue base, blue dashes
  inverter: 'ice', // blue base, pale blue dashes
  generator: 'primary', // barley base, orange dashes
  load: 'accent', // violet base, red dashes
  grid: 'ice', // muted base, pale blue dashes
};

export const POWER_FLOW_NODE_STATES: PowerFlowNodeState[] = [
  'active',
  'idle',
  'standby',
  'fault',
];

export const POWER_FLOW_STATE_WORDS: Record<PowerFlowNodeState, string> = {
  active: 'ACTIVE',
  idle: 'IDLE',
  standby: 'STANDBY',
  fault: 'FAULT',
};

/** Flow below this power (W) is idle: the edge dims and flow stops (§3.1). */
export const POWER_FLOW_IDLE_WATTS = 50;

/** Reference power for the sub-linear flow scale (§3.1). */
export const POWER_FLOW_REFERENCE_WATTS = 12000;

/** Height (px) of the mini inverter pictogram inside an inverter node. */
export const POWER_FLOW_INVERTER_ICON_H = 30;

/** Height (px) of the RUiXU rack-battery pictogram inside a battery node. */
export const POWER_FLOW_BATTERY_ICON_H = 44;

/** Height (px) of one per-string bar row inside a solar node. */
export const POWER_FLOW_STRING_BAR_H = 13;

/** Default value size (px) for a hero readout at 1024×600 (§3.3: 56–72 px). */
export const HERO_READOUT_DEFAULT_SIZE = 64;

/** The strip never shows more than 4 items (§3.4, §5.3). */
export const STATUS_STRIP_MAX_ITEMS = 4;

// ---------------------------------------------------------------------------
// Inverter model specs (nameplate ratings, not live values)
// ---------------------------------------------------------------------------

/**
 * Rated specs for a known inverter model, shown as extra lines in the
 * taller inverter node. These are the manufacturer's nameplate numbers
 * — Kiel's verified hardware truth for the RX-12K (11.4 kW output,
 * 17.1 kW PV max, 228 A battery, 4 MPPTs) — not live readings; the live
 * output is the node's big value. Unknown models get no spec lines
 * (and the generic unit pictogram); never invent specs for a model
 * that is not listed here.
 */
export interface InverterModelSpec {
  /** Display name, e.g. 'RUiXU RX-12K'. */
  model: string;
  /** Substrings that identify the model in a node `model`/sublabel. */
  match: string[];
  /** Rated AC output, kW (omitted when not verified — never invented). */
  outputKw?: number;
  /** Max PV input, kW (omitted when not verified). */
  pvMaxKw?: number;
  /** Max battery charge/discharge current, A (omitted when not verified). */
  batteryAmps?: number;
  /** MPPT tracker count. */
  mppts: number;
}

export const INVERTER_MODEL_SPECS: InverterModelSpec[] = [
  {
    model: 'RUiXU RX-12K',
    match: ['rx12k', 'rx-12k'],
    outputKw: 11.4,
    pvMaxKw: 17.1,
    batteryAmps: 228,
    mppts: 4,
  },
  {
    // Sunon 12: 2 MPPTs (Kiel, Dec 15 2026). Other nameplate numbers
    // are not verified here, so they are omitted, never invented.
    model: 'Sunon 12',
    match: ['sunon12', 'sunon-12'],
    mppts: 2,
  },
  {
    // EG4 12000XP: 2 MPPTs, 12 kW out, 24 kW utilized PV — EG4 spec
    // sheet v1.2 (NUMBER OF MPPTS 2, INPUTS PER MPPT 2/2).
    model: 'EG4 12000XP',
    match: ['12000xp', 'eg412000xp'],
    outputKw: 12,
    pvMaxKw: 24,
    mppts: 2,
  },
];

/** Model names offered by the inverter model selector, in menu order. */
export const INVERTER_MODEL_CHOICES = ['RX-12K', 'Sunon 12', 'EG4 12000XP'] as const;

/** The spec for a model string (node `model`, else its sublabel), or null. */
export function inverterSpecForModel(model: string | undefined): InverterModelSpec | null {
  if (!model) return null;
  const key = model.toLowerCase().replace(/[^a-z0-9]/g, '');
  return INVERTER_MODEL_SPECS.find((s) => s.match.some((m) => key.includes(m))) ?? null;
}

/** The two spec lines for an inverter node, e.g. `OUT 11.4 kW · PV MAX 17.1 kW`. */
export function inverterSpecLines(spec: InverterModelSpec): string[] {
  const lines: string[] = [];
  const top = [
    spec.outputKw != null ? `OUT ${spec.outputKw} kW` : null,
    spec.pvMaxKw != null ? `PV MAX ${spec.pvMaxKw} kW` : null,
  ].filter(Boolean);
  if (top.length) lines.push(top.join(' · '));
  lines.push(
    [spec.batteryAmps != null ? `BATT ${spec.batteryAmps} A` : null, `${spec.mppts} MPPT`]
      .filter(Boolean)
      .join(' · '),
  );
  return lines;
}

// ---------------------------------------------------------------------------
// Generic power node (mini-plan Phase 1)
// ---------------------------------------------------------------------------

/** Semantic role of a standalone power node. */
export type PowerNodeRole = 'source' | 'sink' | 'storage' | 'converter';

/**
 * One-click preset for a power node: the six old node kinds, each
 * filling in role, label, colour and content defaults. Colours are the
 * same fixed per-kind colours as POWER_FLOW_KIND_COLORS above, so a
 * node built from a preset looks exactly like the same node in the old
 * power-flow widget.
 */
export interface PowerNodeRolePreset {
  role: PowerNodeRole;
  label: string;
  color: LcarsColorToken;
  /** Show the inverter pictogram (converter preset only — it is the only
   *  icon drawing that exists). */
  showIcon: boolean;
  /** Show the per-string bars (solar preset only — MPPT data is solar). */
  showStrings: boolean;
}

export const POWER_NODE_ROLE_PRESETS: Record<PowerFlowNodeKind, PowerNodeRolePreset> = {
  solar: { role: 'source', label: 'SOLAR ARRAY', color: 'primary', showIcon: false, showStrings: true },
  battery: { role: 'storage', label: 'BATTERY BANK', color: 'ice', showIcon: false, showStrings: false },
  inverter: { role: 'converter', label: 'INVERTER', color: 'info', showIcon: true, showStrings: false },
  generator: { role: 'source', label: 'GENERATOR', color: 'highlight', showIcon: false, showStrings: false },
  load: { role: 'sink', label: 'HOME LOAD', color: 'secondary', showIcon: false, showStrings: false },
  grid: { role: 'sink', label: 'GRID', color: 'muted', showIcon: false, showStrings: false },
};

/**
 * Widget patch a role preset applies: preset kind + role + colour +
 * label + content defaults. The user can change any of them afterwards;
 * the preset only fills in the starting point.
 */
export function powerNodePresetPatch(kind: PowerFlowNodeKind): Partial<LcarsWidget> {
  const p = POWER_NODE_ROLE_PRESETS[kind];
  return {
    powerNodeKind: kind,
    powerNodeRole: p.role,
    color: p.color,
    label: p.label,
    powerNodeShowIcon: p.showIcon,
    powerNodeShowStrings: p.showStrings,
  };
}

/**
 * The nameplate spec lines for a model, one spec per line — the fix for
 * the overflowing inverter text, where `OUT 11.4 kW · PV MAX 17.1 kW`
 * was a single long line. Unlike inverterSpecLines (kept unchanged for
 * the old power-flow widget), each spec gets its own line.
 */
export function inverterSpecLinesPerLine(spec: InverterModelSpec): string[] {
  return [
    spec.outputKw != null ? `OUT ${spec.outputKw} kW` : null,
    spec.pvMaxKw != null ? `PV MAX ${spec.pvMaxKw} kW` : null,
    spec.batteryAmps != null ? `BATT ${spec.batteryAmps} A` : null,
    `${spec.mppts} MPPT`,
  ].filter((l): l is string => l != null);
}

/**
 * Effective spec lines for a power node, one spec per line. Explicit
 * `powerNodeSpecLines` win; otherwise a known model contributes its
 * nameplate lines (falling back to the sublabel for the model, as the
 * old node does); unknown models get none — specs are never invented.
 */
export function powerNodeSpecLines(
  widget: Pick<LcarsWidget, 'powerNodeModel' | 'powerNodeSpecLines' | 'sublabel'>,
): string[] {
  if (widget.powerNodeSpecLines && widget.powerNodeSpecLines.length > 0) {
    return widget.powerNodeSpecLines;
  }
  const spec = inverterSpecForModel(widget.powerNodeModel ?? widget.sublabel);
  return spec ? inverterSpecLinesPerLine(spec) : [];
}

/**
 * Apply an inverter model change to a document's widgets: set the
 * inverter node's model/sublabel and resize the connected solar
 * string set to the model's MPPT count (RX-12K 4, Sunon 12 / EG4
 * 12000XP 2). Excess strings (highest-numbered first) and their flow
 * lines are removed; missing strings are cloned from an existing
 * string widget into the next free slot below the existing strings
 * (scanning down until a non-overlapping rect is found), each with
 * its own flow line to the inverter. Every element stays an
 * individual movable widget. Unknown model / no connected strings:
 * only the model fields change.
 */
export function applyInverterModel(
  widgets: LcarsWidget[],
  inverterId: string,
  model: string,
): LcarsWidget[] {
  const inverter = widgets.find((w) => w.id === inverterId);
  if (!inverter) return widgets;
  const spec = inverterSpecForModel(model);
  let next = widgets.map((w) =>
    w.id === inverterId
      ? { ...w, powerNodeModel: model, sublabel: model }
      : w,
  );
  if (!spec) return next;
  const stringLines = next.filter(
    (w) => w.type === 'flow-line' && w.flowLineTo === inverterId,
  );
  const strings = stringLines
    .map((l) => next.find((w) => w.id === l.flowLineFrom))
    .filter(
      (w): w is LcarsWidget =>
        w != null && w.type === 'power-node' && w.powerNodeKind === 'solar',
    )
    .sort((a, b) => a.row - b.row || a.col - b.col);
  if (strings.length === 0) return next;
  if (strings.length > spec.mppts) {
    const drop = new Set(strings.slice(spec.mppts).map((w) => w.id));
    next = next.filter(
      (w) =>
        !drop.has(w.id) &&
        !(w.type === 'flow-line' && w.flowLineFrom != null && drop.has(w.flowLineFrom)),
    );
    return next;
  }
  const template = strings[strings.length - 1];
  const lineTemplate = stringLines.find((l) => l.flowLineFrom === template.id);
  const step =
    strings.length > 1 ? Math.max(1, strings[1].row - strings[0].row) : template.rowSpan;
  const overlaps = (col: number, row: number) =>
    next.some(
      (w) =>
        w.type !== 'flow-line' &&
        col < w.col + w.colSpan &&
        col + template.colSpan > w.col &&
        row < w.row + w.rowSpan &&
        row + template.rowSpan > w.row,
    );
  for (let n = strings.length + 1; n <= spec.mppts; n += 1) {
    let row = strings[0].row + step * (n - 1);
    while (overlaps(template.col, row)) row += 1;
    let id = `sch-string-${n}`;
    let suffix = 2;
    while (next.some((w) => w.id === id)) {
      id = `sch-string-${n}-${suffix}`;
      suffix += 1;
    }
    const widget: LcarsWidget = {
      ...template,
      id,
      row,
      label: `STRING ${n}`,
    };
    next = [...next, widget];
    if (lineTemplate) {
      let lineId = `sch-line-string-${n}`;
      suffix = 2;
      while (next.some((w) => w.id === lineId)) {
        lineId = `sch-line-string-${n}-${suffix}`;
        suffix += 1;
      }
      next = [
        ...next,
        {
          ...lineTemplate,
          id: lineId,
          row,
          flowLineFrom: id,
          flowLineTo: inverterId,
        },
      ];
    }
  }
  return next;
}
