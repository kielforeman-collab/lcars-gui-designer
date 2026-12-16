import React from "react";
import { Plus, Trash2, Ungroup } from "lucide-react";
import { COLOR_TOKENS } from "../../../data/themes";
import type {
  LcarsColorToken,
  LcarsThemePalette,
  LcarsWidget,
  PowerFlowNodeKind,
  PowerFlowNodeState,
} from "../../../types/lcars";
import { DEMO_SNAPSHOT, getPathValue } from "../../../utils/bindings";
import {
  FLOW_LINE_FACES,
  INVERTER_MODEL_CHOICES,
  inverterSpecForModel,
  POWER_FLOW_KIND_LABELS,
  POWER_FLOW_NODE_STATES,
  POWER_FLOW_PRESETS,
  POWER_NODE_ROLE_PRESETS,
  flowLineReferencesValid,
  powerFlowPresetEdges,
  powerFlowPresetNodes,
  powerNodePresetPatch,
} from "../../../utils/powerFlow";
import { groupChildren, groupIssues } from "../../../utils/groups";
import { BindingSection } from "./TypographyAndTheme";

export const PowerFlowSection: React.FC<{
  w: LcarsWidget;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, update }) => {
  const nodes = w.nodes ?? [];
  const edges = w.edges ?? [];
  // String count follows the inverter data (demo snapshot: 4 MPPTs on
  // the RX-12K); the renderer resolves the live count at render time.
  const demoMppts = getPathValue(DEMO_SNAPSHOT, 'inverters[0].mppts');
  const stringCount =
    Array.isArray(demoMppts) && demoMppts.length > 0 ? demoMppts.length : 4;
  const [activeNodeId, setActiveNodeId] = React.useState<string | null>(
    nodes[0]?.id ?? null,
  );
  const activeNode = nodes.find((n) => n.id === activeNodeId) ?? nodes[0];
  const patchNode = (id: string, patch: Partial<(typeof nodes)[number]>) =>
    update({ nodes: nodes.map((n) => (n.id === id ? { ...n, ...patch } : n)) }, false);

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        Power-Flow Diagram
      </span>

      <div>
        <span className="block text-[11px] text-neutral-400 mb-1.5">Preset</span>
        <div className="grid grid-cols-3 gap-1.5">
          {POWER_FLOW_PRESETS.map((preset) => (
            <button
              key={preset.value}
              type="button"
              onClick={() =>
                update({
                  powerFlowPreset: preset.value,
                  nodes: powerFlowPresetNodes(preset.value),
                  edges: powerFlowPresetEdges(preset.value),
                })
              }
              className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                (w.powerFlowPreset ?? 'solar-home') === preset.value
                  ? 'bg-[#232838] border-[#FF9900] text-white'
                  : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {preset.label}
            </button>
          ))}
        </div>
        <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
          Applying a preset replaces all nodes and edges.
        </p>
      </div>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Animate flow lines</span>
        <input
          type="checkbox"
          checked={Boolean(w.animated)}
          onChange={(e) => update({ animated: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Alternate dash colours</span>
        <input
          type="checkbox"
          checked={w.flowAlternateColors !== false}
          onChange={(e) => update({ flowAlternateColors: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        Animated dashes alternate between the flow colour and a second accent, so the
        flow reads as moving segments.
      </p>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show arrow</span>
        <input
          type="checkbox"
          checked={w.flowShowArrow !== false}
          onChange={(e) => update({ flowShowArrow: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        The arrowhead scales with the line width — at big widths it can look odd, so
        turn it off for a clean line.
      </p>

      <label className="block">
        <span className="flex items-center justify-between text-xs text-neutral-300">
          <span>Flow line width</span>
          <span className="text-neutral-500 tabular-nums">+{w.flowWidthExtra ?? 0}px</span>
        </span>
        <input
          type="range"
          min={0}
          max={32}
          step={2}
          value={w.flowWidthExtra ?? 0}
          onChange={(e) => update({ flowWidthExtra: Number(e.target.value) })}
          className="w-full accent-[#FF9900]"
        />
      </label>

      {nodes.some((n) => n.kind === 'solar') && (
        <div className="space-y-1.5">
          <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
            <span>Per-string graphs (solar node)</span>
            <input
              type="checkbox"
              checked={w.stringGraphs !== false}
              onChange={(e) => update({ stringGraphs: e.target.checked })}
              className="accent-[#FF9900]"
            />
          </label>
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            A little bar per MPPT string, showing that string's output separately.
            The string count follows the inverter data ({stringCount} on the RX-12K).
          </p>
          {w.stringGraphs !== false && (
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: stringCount }, (_, i) => {
                const hidden = (w.hiddenStrings ?? []).includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const next = hidden
                        ? (w.hiddenStrings ?? []).filter((h) => h !== i)
                        : [...(w.hiddenStrings ?? []), i];
                      update({ hiddenStrings: next });
                    }}
                    className={`px-2 py-1 text-xs rounded-md border transition-colors ${
                      hidden
                        ? 'bg-[#0A0C10] border-[#252A36] text-neutral-500 line-through'
                        : 'bg-[#232838] border-[#FF9900] text-white'
                    }`}
                  >
                    S{i + 1}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeNode && (
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">Nodes</span>
            <button
              type="button"
              onClick={() => {
                const id = `node-${Date.now()}`;
                update({
                  nodes: [
                    ...nodes,
                    {
                      id,
                      label: 'NEW NODE',
                      kind: 'load' as PowerFlowNodeKind,
                      value: 0,
                      unit: 'W',
                      state: 'idle' as PowerFlowNodeState,
                      x: 0.5,
                      y: 0.5,
                    },
                  ],
                });
                setActiveNodeId(id);
              }}
              className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Add Node
            </button>
          </div>
          <select
            value={activeNode.id}
            onChange={(e) => setActiveNodeId(e.target.value)}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
          >
            {nodes.map((n) => (
              <option key={n.id} value={n.id}>
                {n.label} ({POWER_FLOW_KIND_LABELS[n.kind]})
              </option>
            ))}
          </select>
          <div className="grid grid-cols-2 gap-2">
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Label</span>
              <input
                type="text"
                value={activeNode.label}
                onChange={(e) => patchNode(activeNode.id, { label: e.target.value })}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Kind</span>
              <select
                value={activeNode.kind}
                onChange={(e) =>
                  patchNode(activeNode.id, { kind: e.target.value as PowerFlowNodeKind })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                {(Object.keys(POWER_FLOW_KIND_LABELS) as PowerFlowNodeKind[]).map((k) => (
                  <option key={k} value={k}>
                    {POWER_FLOW_KIND_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Power (W)</span>
              <input
                type="number"
                value={activeNode.value}
                onChange={(e) => patchNode(activeNode.id, { value: Number(e.target.value) || 0 })}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">State</span>
              <select
                value={activeNode.state}
                onChange={(e) =>
                  patchNode(activeNode.id, { state: e.target.value as PowerFlowNodeState })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                {POWER_FLOW_NODE_STATES.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </label>
            {activeNode.kind === 'inverter' && (
              <label className="block col-span-2">
                <span className="block text-[11px] text-neutral-400 mb-1">Inverter model</span>
                <input
                  type="text"
                  value={activeNode.model ?? ''}
                  onChange={(e) =>
                    patchNode(activeNode.id, { model: e.target.value || undefined })
                  }
                  placeholder="e.g. RX-12K"
                  className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                />
                <span className="block text-[11px] text-neutral-500 mt-0.5">
                  Drives the spec lines and the mini pictogram of the unit. Known
                  models show their ratings; anything else gets the generic
                  silhouette and no spec lines.
                </span>
              </label>
            )}
            <label className="block col-span-2">
              <span className="block text-[11px] text-neutral-400 mb-1">Sublabel</span>
              <input
                type="text"
                value={activeNode.sublabel ?? ''}
                onChange={(e) => patchNode(activeNode.id, { sublabel: e.target.value })}
                placeholder="e.g. 4 STRINGS · RX-12K"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Secondary value</span>
              <input
                type="number"
                value={activeNode.secondaryValue ?? ''}
                placeholder="—"
                onChange={(e) => {
                  const num = Number(e.target.value);
                  patchNode(activeNode.id, {
                    secondaryValue: e.target.value === '' || !Number.isFinite(num) ? undefined : num,
                  });
                }}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs tabular-nums"
              />
            </label>
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Secondary unit</span>
              <input
                type="text"
                value={activeNode.secondaryUnit ?? ''}
                onChange={(e) => patchNode(activeNode.id, { secondaryUnit: e.target.value })}
                placeholder="kWh today / % SoC"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
              />
            </label>
          </div>
          <BindingSection
            binding={activeNode.binding}
            onChange={(next) => patchNode(activeNode.id, { binding: next })}
          />
          <div className="flex items-center justify-between">
            <span className="text-[11px] text-neutral-500 tabular-nums">
              Position {Math.round(activeNode.x * 100)}% × {Math.round(activeNode.y * 100)}%
            </span>
            {nodes.length > 1 && (
              <button
                type="button"
                onClick={() => {
                  const next = nodes.filter((n) => n.id !== activeNode.id);
                  update({ nodes: next, edges: edges.filter((e) => e.from !== activeNode.id && e.to !== activeNode.id) });
                  setActiveNodeId(next[0]?.id ?? null);
                }}
                className="text-[11px] text-red-400 hover:underline"
              >
                Delete node
              </button>
            )}
          </div>
        </div>
      )}

      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-medium text-neutral-400">Edges</span>
          <button
            type="button"
            disabled={nodes.length < 2}
            onClick={() =>
              update({
                edges: [
                  ...edges,
                  { from: nodes[0].id, to: nodes[1].id, animated: true },
                ],
              })
            }
            className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5 disabled:opacity-40"
          >
            <Plus className="w-3 h-3" /> Add Edge
          </button>
        </div>
        {edges.map((edge, idx) => (
          <div key={idx} className="flex items-center gap-1.5">
            <select
              value={edge.from}
              aria-label="Edge source node"
              onChange={(e) => {
                const next = edges.map((ed, i) => (i === idx ? { ...ed, from: e.target.value } : ed));
                update({ edges: next });
              }}
              className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <span className="text-neutral-500 text-xs">→</span>
            <select
              value={edge.to}
              aria-label="Edge target node"
              onChange={(e) => {
                const next = edges.map((ed, i) => (i === idx ? { ...ed, to: e.target.value } : ed));
                update({ edges: next });
              }}
              className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            >
              {nodes.map((n) => (
                <option key={n.id} value={n.id}>
                  {n.label}
                </option>
              ))}
            </select>
            <input
              type="text"
              value={edge.label ?? ''}
              aria-label="Edge label"
              placeholder="DC"
              onChange={(e) => {
                const next = edges.map((ed, i) =>
                  i === idx ? { ...ed, label: e.target.value || undefined } : ed,
                );
                update({ edges: next }, false);
              }}
              className="w-12 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs"
            />
            <button
              type="button"
              onClick={() => update({ edges: edges.filter((_, i) => i !== idx) })}
              className="p-1 text-neutral-500 hover:text-red-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          </div>
        ))}
        <p className="text-[11px] text-neutral-500 leading-relaxed">
          Flow thickness and speed follow the source node's power; edges below
          50 W dim and stop. Zero flow shows 0 W with the node's state word.
        </p>
      </div>
    </div>
  );
};

/**
 * Generic power node section (mini-plan Phase 1). Role presets fill in
 * the defaults (kind, role, colour, label, content toggles); every
 * content block is individually toggleable afterwards. Spec lines are
 * one spec per line — empty means "derive from the model", and unknown
 * models get no lines at all.
 */
export const PowerNodeSection: React.FC<{
  w: LcarsWidget;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, update }) => {
  // String count follows the inverter data (demo snapshot: 4 MPPTs on
  // the RX-12K); the renderer resolves the live count at render time.
  const demoMppts = getPathValue(DEMO_SNAPSHOT, 'inverters[0].mppts');
  const stringCount =
    Array.isArray(demoMppts) && demoMppts.length > 0 ? demoMppts.length : 4;
  const specText = (w.powerNodeSpecLines ?? []).join('\n');
  const toggle = (
    label: string,
    checked: boolean,
    onChange: (next: boolean) => void,
    hint?: string,
  ) => (
    <div>
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>{label}</span>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="accent-[#FF9900]"
        />
      </label>
      {hint && <p className="text-[11px] text-neutral-500 leading-relaxed mt-0.5">{hint}</p>}
    </div>
  );

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        Power Node
      </span>

      <div>
        <span className="block text-[11px] text-neutral-400 mb-1.5">Role preset</span>
        <div className="grid grid-cols-3 gap-1.5">
          {(Object.keys(POWER_NODE_ROLE_PRESETS) as PowerFlowNodeKind[]).map((kind) => {
            const preset = POWER_NODE_ROLE_PRESETS[kind];
            return (
              <button
                key={kind}
                type="button"
                onClick={() => update(powerNodePresetPatch(kind))}
                title={`${preset.role} — fills in label, colour and content defaults`}
                className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                  (w.powerNodeKind ?? 'solar') === kind
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {POWER_FLOW_KIND_LABELS[kind]}
              </button>
            );
          })}
        </div>
        <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
          A preset fills in the role, label, colour and content defaults.
          Change any of them afterwards.
        </p>
      </div>

      <label className="block">
        <span className="block text-[11px] text-neutral-400 mb-1">State</span>
        <select
          value={w.powerNodeState ?? 'active'}
          onChange={(e) => update({ powerNodeState: e.target.value as PowerFlowNodeState })}
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        >
          {POWER_FLOW_NODE_STATES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </label>

      <label className="block">
        <span className="block text-[11px] text-neutral-400 mb-1">Inverter model</span>
        <select
          value={INVERTER_MODEL_CHOICES.includes(w.powerNodeModel as never) ? w.powerNodeModel : ''}
          onChange={(e) => update({ powerNodeModel: e.target.value })}
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        >
          <option value="" disabled>
            {w.powerNodeModel ? w.powerNodeModel : 'Select model'}
          </option>
          {INVERTER_MODEL_CHOICES.map((m) => (
            <option key={m} value={m}>
              {m} — {inverterSpecForModel(m)?.mppts} MPPT
            </option>
          ))}
        </select>
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        Switching model resizes the connected solar strings to its MPPT
        count (RX-12K 4, Sunon 12 / EG4 12000XP 2) and shows its
        nameplate spec lines. Specs are never invented.
      </p>

      <label className="block">
        <span className="block text-[11px] text-neutral-400 mb-1">
          Spec lines (one per line — empty derives from the model)
        </span>
        <textarea
          value={specText}
          onChange={(e) => {
            const lines = e.target.value
              .split('\n')
              .map((l) => l.trim())
              .filter((l) => l.length > 0);
            update({ powerNodeSpecLines: lines }, false);
          }}
          placeholder={'OUT 11.4 kW\nPV MAX 17.1 kW\nBATT 228 A\n4 MPPT'}
          rows={4}
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        />
      </label>

      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Secondary value</span>
          <input
            type="number"
            value={w.powerNodeSecondaryValue ?? ''}
            onChange={(e) =>
              update({
                powerNodeSecondaryValue:
                  e.target.value === '' ? undefined : Number(e.target.value),
              })
            }
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Secondary unit</span>
          <input
            type="text"
            value={w.powerNodeSecondaryUnit ?? ''}
            onChange={(e) => update({ powerNodeSecondaryUnit: e.target.value }, false)}
            placeholder="kWh today / % SoC"
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
          />
        </label>
      </div>

      {w.powerNodeRole === 'converter' &&
        toggle(
          'Inverter pictogram',
          w.powerNodeShowIcon !== false,
          (next) => update({ powerNodeShowIcon: next }),
          'Only a converter node has an icon drawing.',
        )}
      {toggle(
        'Secondary value',
        w.powerNodeShowSecondary !== false,
        (next) => update({ powerNodeShowSecondary: next }),
      )}
      {toggle(
        'State line',
        w.powerNodeShowState !== false,
        (next) => update({ powerNodeShowState: next }),
        'The state word (ACTIVE / IDLE / STANDBY / FAULT) is never truncated.',
      )}

      {(w.powerNodeKind ?? 'solar') === 'solar' && (
        <div className="space-y-1.5">
          {toggle(
            'Per-string graphs',
            w.powerNodeShowStrings !== false,
            (next) => update({ powerNodeShowStrings: next }),
            `A little bar per MPPT string. The string count follows the inverter data (${stringCount} on the RX-12K).`,
          )}
          {w.powerNodeShowStrings !== false && (
            <div className="flex flex-wrap gap-1.5">
              {Array.from({ length: stringCount }, (_, i) => {
                const hidden = (w.hiddenStrings ?? []).includes(i);
                return (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      const next = hidden
                        ? (w.hiddenStrings ?? []).filter((h) => h !== i)
                        : [...(w.hiddenStrings ?? []), i];
                      update({ hiddenStrings: next });
                    }}
                    className={`px-2 py-1 text-xs rounded-md border transition-colors ${
                      hidden
                        ? 'bg-[#0A0C10] border-[#252A36] text-neutral-500 line-through'
                        : 'bg-[#232838] border-[#FF9900] text-white'
                    }`}
                  >
                    S{i + 1}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {toggle(
        'Mini graph (from Bars)',
        w.powerNodeShowGraph === true,
        (next) => update({ powerNodeShowGraph: next }),
        'Renders the widget\u2019s Bars as little rows. No bars, no graph — a graph is never invented data.',
      )}
    </div>
  );
};

/**
 * Alert symbol section (borrowed from LCARdS — see
 * src/utils/alertSymbol.ts and src/utils/alertBand.ts). Condition
 * picker, the two cavity text lines, display mode (symbol or band),
 * sweep speed and the animation switch. Picking a condition
 * re-applies that preset's colours and default texts — the texts are
 * editable after, so a custom wording survives until the condition is
 * picked again. The speed slider drives both displays; the grow
 * slider only applies to the band.
 */

export const FlowLineSection: React.FC<{
  w: LcarsWidget;
  widgets: LcarsWidget[];
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, widgets, theme, update }) => {
  const { issues } = flowLineReferencesValid(w, widgets);
  const candidates = widgets.filter((cand) => cand.id !== w.id);
  const selectClass =
    'w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]';
  const endpointSelect = (
    label: string,
    value: string | undefined,
    onChange: (next: string | undefined) => void,
  ) => (
    <label className="block">
      <span className="block text-[11px] text-neutral-400 mb-1">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) => onChange(e.target.value || undefined)}
        className={selectClass}
      >
        <option value="">— pick a widget —</option>
        {candidates.map((cand) => (
          <option key={cand.id} value={cand.id}>
            {cand.label || cand.type} ({cand.type})
          </option>
        ))}
      </select>
    </label>
  );
  const faceSelect = (
    label: string,
    value: string | undefined,
    onChange: (next: 'top' | 'bottom' | 'left' | 'right') => void,
  ) => (
    <label className="block">
      <span className="block text-[11px] text-neutral-400 mb-1">{label}</span>
      <select
        value={value ?? 'right'}
        onChange={(e) => onChange(e.target.value as 'top' | 'bottom' | 'left' | 'right')}
        className={selectClass}
      >
        {FLOW_LINE_FACES.map((face) => (
          <option key={face.value} value={face.value}>
            {face.label}
          </option>
        ))}
      </select>
    </label>
  );
  const colorSelect = (
    label: string,
    value: LcarsColorToken | undefined,
    onChange: (next: LcarsColorToken | undefined) => void,
  ) => (
    <label className="block">
      <span className="block text-[11px] text-neutral-400 mb-1">{label}</span>
      <select
        value={value ?? ''}
        onChange={(e) =>
          onChange((e.target.value || undefined) as LcarsColorToken | undefined)
        }
        className={selectClass}
      >
        <option value="">Auto (from source)</option>
        {COLOR_TOKENS.map((tok) => (
          <option key={tok} value={tok}>
            {theme.colorLabels[tok]}
          </option>
        ))}
      </select>
    </label>
  );

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        Flow Line
      </span>

      {issues.length > 0 && (
        <div
          className="rounded-md border px-2.5 py-2"
          style={{
            borderColor: theme.colors.alert,
            backgroundColor: 'rgba(255, 68, 68, 0.08)',
          }}
        >
          <p className="text-[11px] leading-relaxed" style={{ color: theme.colors.alert }}>
            ⚠ {issues.join('; ')} — the line draws nothing until both ends
            point at widgets.
          </p>
        </div>
      )}

      <div className="grid grid-cols-2 gap-2">
        {endpointSelect('From (source)', w.flowLineFrom, (next) =>
          update({ flowLineFrom: next }),
        )}
        {faceSelect('From connector', w.flowLineFromFace, (next) =>
          update({ flowLineFromFace: next }),
        )}
        {endpointSelect('To (target)', w.flowLineTo, (next) =>
          update({ flowLineTo: next }),
        )}
        {faceSelect('To connector', w.flowLineToFace, (next) =>
          update({ flowLineToFace: next }),
        )}
      </div>
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        The line snaps to the midpoint of the chosen face on each widget
        and re-routes when either widget moves or resizes. Flow power
        comes from the source widget's value; below 50 W the line dims
        and stops, and zero flow shows 0 W with the source state word.
      </p>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Animate flow</span>
        <input
          type="checkbox"
          checked={w.animated !== false}
          onChange={(e) => update({ animated: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Alternate dash colours</span>
        <input
          type="checkbox"
          checked={w.flowLineAlternateColors !== false}
          onChange={(e) => update({ flowLineAlternateColors: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show arrow</span>
        <input
          type="checkbox"
          checked={w.flowLineShowArrow !== false}
          onChange={(e) => update({ flowLineShowArrow: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        The arrowhead scales with the line width — at big widths it can look odd, so
        turn it off for a clean line.
      </p>

      <label className="block">
        <span className="flex items-center justify-between text-xs text-neutral-300">
          <span>Line width</span>
          <span className="text-neutral-500 tabular-nums">+{w.flowLineWidthExtra ?? 0}px</span>
        </span>
        <input
          type="range"
          min={0}
          max={32}
          step={2}
          value={w.flowLineWidthExtra ?? 0}
          onChange={(e) => update({ flowLineWidthExtra: Number(e.target.value) })}
          className="w-full accent-[#FF9900]"
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Auto speed (from power)</span>
        <input
          type="checkbox"
          checked={w.flowLineDuration == null && w.flowLineSpeed == null}
          onChange={(e) => {
            if (e.target.checked) {
              update({ flowLineDuration: undefined, flowLineSpeed: undefined });
            } else {
              update({ flowLineDuration: undefined, flowLineSpeed: 1 });
            }
          }}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="block">
        <span className="flex items-center justify-between text-xs text-neutral-300">
          <span>Animation speed</span>
          <span className="text-neutral-500 tabular-nums">
            ×{w.flowLineSpeed ?? 1}
          </span>
        </span>
        <input
          type="range"
          min={0.25}
          max={4}
          step={0.25}
          value={w.flowLineSpeed ?? 1}
          disabled={w.flowLineSpeed == null}
          onChange={(e) => update({ flowLineSpeed: Number(e.target.value) })}
          className="w-full accent-[#FF9900] disabled:opacity-40"
        />
        <span className="flex items-center justify-between text-[11px] text-neutral-500">
          <span>slower</span>
          <span>faster</span>
        </span>
      </label>

      {w.flowLineDuration != null && (
        <p className="text-[11px] text-neutral-400 leading-relaxed">
          Custom cycle {w.flowLineDuration} s is set — it overrides the
          speed slider.{' '}
          <button
            type="button"
            className="text-[#FF9900] underline underline-offset-2"
            onClick={() => update({ flowLineDuration: undefined })}
          >
            Use speed instead
          </button>
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        {colorSelect('Base colour', w.flowLineColor, (next) =>
          update({ flowLineColor: next }),
        )}
        {colorSelect('Dash colour', w.flowLineAltColor, (next) =>
          update({ flowLineAltColor: next }),
        )}
      </div>
    </div>
  );
};

/** Group wrapper section (mini-plan Phase 3): children, lock, ungroup.
 *  The frame itself is derived from the children, so there is no frame
 *  size to edit here — resize the children and the frame follows. */
export const GroupSection: React.FC<{
  w: LcarsWidget;
  widgets: LcarsWidget[];
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onUngroupWidget: (id: string) => void;
}> = ({ w, widgets, theme, update, onUngroupWidget }) => {
  const children = groupChildren(w, widgets);
  const issues = groupIssues(w, widgets);
  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        Group · {children.length} widget{children.length === 1 ? '' : 's'}
      </span>

      {issues.length > 0 && (
        <div
          className="rounded-md border px-2.5 py-2"
          style={{
            borderColor: theme.colors.alert,
            backgroundColor: 'rgba(255, 68, 68, 0.08)',
          }}
        >
          <p className="text-[11px] leading-relaxed" style={{ color: theme.colors.alert }}>
            ⚠ {issues.join('; ')} — the frame ignores what it cannot find.
          </p>
        </div>
      )}

      {children.length > 0 ? (
        <ul className="space-y-1">
          {children.map((child) => (
            <li
              key={child.id}
              className="flex items-center justify-between rounded-md border border-[#252A36] bg-[#0A0C10] px-2 py-1.5 text-xs"
            >
              <span className="text-neutral-200 truncate">{child.label || child.type}</span>
              <span className="text-neutral-500 shrink-0 ml-2">{child.type}</span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="text-[11px] text-neutral-500 leading-relaxed">
          Empty group — nothing inside it yet. Ungroup to remove the frame.
        </p>
      )}

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Lock group (frame cannot move)</span>
        <input
          type="checkbox"
          checked={w.locked ?? false}
          onChange={(e) => update({ locked: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show frame in preview</span>
        <input
          type="checkbox"
          checked={w.showFrameInPreview ?? false}
          onChange={(e) => update({ showFrameInPreview: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Off by default: the dotted frame and label stay out of Live
        Preview and exports. The editor canvas always shows the frame
        so the group stays visible while you work on it.
      </p>

      <button
        type="button"
        onClick={() => onUngroupWidget(w.id)}
        className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
      >
        <Ungroup className="w-3.5 h-3.5" />
        Ungroup — keep children in place
      </button>

      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Dragging the frame moves every child with it; dragging a child
        inside moves just that child, and the frame follows. Deleting
        the group removes the frame only — the children stay. Groups
        cannot contain groups in v1.
      </p>
    </div>
  );
};

/** Status-strip section (Phase 3, §3.4): up to 4 items + clock toggle. */
