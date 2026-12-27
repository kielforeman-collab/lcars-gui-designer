import React, { useState } from 'react';
import { Link2, Plus, Trash2 } from 'lucide-react';
import { COLOR_TOKENS, resolveColor } from '../../../data/themes';
import type { LcarsThemePalette, LcarsWidget } from '../../../types/lcars';
import { CAP_STYLES, SCHEMATIC_PRESETS } from './shared';
import { BindingSection } from './TypographyAndTheme';

interface ListAndFormSectionsProps {
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}

export const ListAndFormSections: React.FC<ListAndFormSectionsProps> = ({
  w,
  theme,
  update,
}) => {
  // Which status-list row has its data-binding editor expanded (§5.1).
  const [statusBindingRow, setStatusBindingRow] = useState<string | null>(null);

  return (
    <>
      {/* Bar Panel Notch */}
      {w.type === 'bar-panel' && (
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Cutout Notch Position
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {(['top', 'bottom'] as const).map((pos) => (
              <button
                key={pos}
                type="button"
                onClick={() => update({ notchPosition: pos })}
                className={`px-2 py-1.5 text-xs capitalize rounded-md border transition-colors ${
                  (w.notchPosition ?? 'top') === pos
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {pos} Notch
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Cap Style */}
      {(w.type === 'bar' || w.type === 'cap' || w.type === 'button' || w.type === 'button-group') && (
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Endcap Shape
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {CAP_STYLES.map((cap) => (
              <button
                key={cap.value}
                type="button"
                onClick={() => update({ capStyle: cap.value })}
                className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                  (w.capStyle ?? 'pill') === cap.value
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {cap.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Alignment */}
      {(w.type === 'bar' || w.type === 'text-bar' || w.type === 'heading') && (
        <div>
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Title Alignment
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {(['left', 'center', 'right'] as const).map((al) => (
              <button
                key={al}
                type="button"
                onClick={() => update({ align: al })}
                className={`px-2 py-1 text-xs capitalize rounded-md border transition-colors ${
                  (w.align ?? 'right') === al
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400'
                }`}
              >
                {al}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Numeric Value / Range */}
      {(w.type === 'slider' || w.type === 'gauge' || w.type === 'readout' || w.type === 'hero-readout' || w.type === 'power-node') && (
        <div className="grid grid-cols-3 gap-2 pt-2 border-t border-[#222632]">
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">Value</span>
            <input
              type="number"
              value={w.value ?? 0}
              onChange={(e) => update({ value: Number(e.target.value) })}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">Unit</span>
            <input
              type="text"
              value={w.unit ?? ''}
              onChange={(e) => update({ unit: e.target.value }, false)}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs"
            />
          </label>
          {w.type !== 'readout' && w.type !== 'hero-readout' && (
            <label className="block">
              <span className="block text-[11px] text-neutral-400 mb-1">Max</span>
              <input
                type="number"
                value={w.max ?? 100}
                onChange={(e) => update({ max: Number(e.target.value) || 100 })}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
              />
            </label>
          )}
        </div>
      )}

      {/* Toggle labels */}
      {w.type === 'toggle' && (
        <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[#222632]">
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">Active Text</span>
            <input
              type="text"
              value={w.onLabel ?? 'ONLINE'}
              onChange={(e) => update({ onLabel: e.target.value }, false)}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">Standby Text</span>
            <input
              type="text"
              value={w.offLabel ?? 'STANDBY'}
              onChange={(e) => update({ offLabel: e.target.value }, false)}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs"
            />
          </label>
        </div>
      )}

      {/* Keypad Footer Command Keys */}
      {w.type === 'keypad' && (
        <div className="space-y-2 pt-2 border-t border-[#222632]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">Command Keys</span>
            {w.keypadBuffer && (
              <button
                type="button"
                onClick={() => update({ keypadBuffer: '' })}
                className="text-[10px] text-[#FF9900] hover:underline"
              >
                Clear Code
              </button>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            {[0, 1, 2].map((idx) => {
              const labels = w.keypadFooterLabels ?? ['CLEAR', 'ENTER', 'LOCK'];
              return (
                <input
                  key={idx}
                  type="text"
                  value={labels[idx] ?? ''}
                  onChange={(e) => {
                    const next = [...labels];
                    next[idx] = e.target.value;
                    update({ keypadFooterLabels: next }, false);
                  }}
                  className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code uppercase"
                />
              );
            })}
          </div>
        </div>
      )}

      {/* Schematic Preset */}
      {w.type === 'schematic' && (
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Blueprint Preset
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            {SCHEMATIC_PRESETS.map((preset) => (
              <button
                key={preset.value}
                type="button"
                onClick={() => update({ schematicPreset: preset.value })}
                className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                  (w.schematicPreset ?? 'msd') === preset.value
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {preset.label}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Cascade options */}
      {w.type === 'cascade' && (
        <div className="space-y-2.5 pt-2 border-t border-[#222632]">
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">
              Data Columns ({w.cascadeCols ?? 5})
            </span>
            <input
              type="range"
              min={3}
              max={10}
              value={w.cascadeCols ?? 5}
              onChange={(e) => update({ cascadeCols: Number(e.target.value) })}
              className="w-full accent-[#FF9900]"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
            <span>Live Data Stream</span>
            <input
              type="checkbox"
              checked={Boolean(w.animated)}
              onChange={(e) => update({ animated: e.target.checked })}
              className="accent-[#FF9900]"
            />
          </label>
          <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
            <span>Voyager Bullet Style</span>
            <input
              type="checkbox"
              checked={Boolean(w.cascadeBullets)}
              onChange={(e) => update({ cascadeBullets: e.target.checked })}
              className="accent-[#FF9900]"
            />
          </label>
        </div>
      )}

      {/* Accordion Items */}
      {w.type === 'accordion' && (
        <div className="space-y-2 pt-2 border-t border-[#222632]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">Accordion Sections</span>
            <button
              type="button"
              onClick={() => {
                const items = w.accordionItems ?? [];
                update({
                  accordionItems: [
                    ...items,
                    {
                      id: `acc-${Date.now()}`,
                      title: `SECTION 0${items.length + 1}`,
                      content: 'Subspace telemetry details and system notes.',
                      open: false,
                    },
                  ],
                });
              }}
              className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Add
            </button>
          </div>
          <div className="space-y-2">
            {(w.accordionItems ?? []).map((item, idx) => (
              <div
                key={item.id}
                className="p-2 rounded-md bg-[#0A0C10] border border-[#252A36] space-y-1.5"
              >
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={item.title}
                    onChange={(e) => {
                      const next = (w.accordionItems ?? []).map((it, i) =>
                        i === idx ? { ...it, title: e.target.value } : it
                      );
                      update({ accordionItems: next }, false);
                    }}
                    className="flex-1 min-w-0 bg-[#111318] border border-[#252A36] rounded px-2 py-1 text-xs"
                  />
                  <button
                    type="button"
                    title={item.open ? 'Default open' : 'Default closed'}
                    onClick={() => {
                      const next = (w.accordionItems ?? []).map((it, i) =>
                        i === idx ? { ...it, open: !it.open } : it
                      );
                      update({ accordionItems: next });
                    }}
                    className={`px-1.5 py-0.5 rounded text-[10px] border ${
                      item.open
                        ? 'border-[#FF9900] text-[#FF9900]'
                        : 'border-[#252A36] text-neutral-500'
                    }`}
                  >
                    {item.open ? 'Open' : 'Shut'}
                  </button>
                  {(w.accordionItems?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        update({
                          accordionItems: (w.accordionItems ?? []).filter((_, i) => i !== idx),
                        })
                      }
                      className="p-1 text-neutral-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                <textarea
                  rows={2}
                  value={item.content}
                  onChange={(e) => {
                    const next = (w.accordionItems ?? []).map((it, i) =>
                      i === idx ? { ...it, content: e.target.value } : it
                    );
                    update({ accordionItems: next }, false);
                  }}
                  className="w-full bg-[#111318] border border-[#252A36] rounded px-2 py-1 text-[11px] text-neutral-300 resize-none"
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Bullet List Items */}
      {w.type === 'bullet-list' && (
        <div className="space-y-2 pt-2 border-t border-[#222632]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">List Items</span>
            <button
              type="button"
              onClick={() => {
                const items = w.bulletItems ?? [];
                update({
                  bulletItems: [
                    ...items,
                    {
                      id: `bl-${Date.now()}`,
                      text: `LOG ENTRY 0${items.length + 1}`,
                      color: COLOR_TOKENS[items.length % COLOR_TOKENS.length],
                    },
                  ],
                });
              }}
              className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Add Item
            </button>
          </div>
          <div className="space-y-1.5">
            {(w.bulletItems ?? []).map((item, idx) => (
              <div key={item.id} className="flex items-center gap-1.5">
                <button
                  type="button"
                  title="Cycle bullet color"
                  onClick={() => {
                    const nextTok =
                      COLOR_TOKENS[(COLOR_TOKENS.indexOf(item.color) + 1) % COLOR_TOKENS.length];
                    const next = (w.bulletItems ?? []).map((it, i) =>
                      i === idx ? { ...it, color: nextTok } : it
                    );
                    update({ bulletItems: next });
                  }}
                  className="w-4 h-6 rounded-[3px] shrink-0"
                  style={{ backgroundColor: resolveColor(theme, item.color) }}
                />
                <input
                  type="text"
                  value={item.text}
                  onChange={(e) => {
                    const next = (w.bulletItems ?? []).map((it, i) =>
                      i === idx ? { ...it, text: e.target.value } : it
                    );
                    update({ bulletItems: next }, false);
                  }}
                  className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                />
                {(w.bulletItems?.length ?? 0) > 1 && (
                  <button
                    type="button"
                    onClick={() =>
                      update({
                        bulletItems: (w.bulletItems ?? []).filter((_, i) => i !== idx),
                      })
                    }
                    className="p-1 text-neutral-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Button Group Orientation & Items */}
      {w.type === 'button-group' && (
        <div className="space-y-3 pt-2 border-t border-[#222632]">
          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Stack Direction
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(['vertical', 'horizontal'] as const).map((dir) => (
                <button
                  key={dir}
                  type="button"
                  onClick={() => update({ orientation: dir })}
                  className={`px-2 py-1 text-xs capitalize rounded-md border transition-colors ${
                    (w.orientation ?? 'vertical') === dir
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400'
                  }`}
                >
                  {dir}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1.5">
              <span className="text-[11px] font-medium text-neutral-400">Buttons</span>
              <button
                type="button"
                onClick={() => {
                  const items = w.items ?? [];
                  const nextColor = COLOR_TOKENS[items.length % COLOR_TOKENS.length];
                  update({
                    items: [
                      ...items,
                      {
                        id: `btn-${Date.now()}`,
                        label: `PANEL ${items.length + 1}`,
                        code: `0${items.length + 1}-47`,
                        color: nextColor,
                      },
                    ],
                  });
                }}
                className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
              >
                <Plus className="w-3 h-3" /> Add
              </button>
            </div>
            <div className="space-y-1.5">
              {(w.items ?? []).map((item, idx) => (
                <div key={item.id} className="flex items-center gap-1.5">
                  <button
                    type="button"
                    title="Cycle color"
                    onClick={() => {
                      const nextTok =
                        COLOR_TOKENS[(COLOR_TOKENS.indexOf(item.color) + 1) % COLOR_TOKENS.length];
                      const nextItems = (w.items ?? []).map((it, i) =>
                        i === idx ? { ...it, color: nextTok } : it
                      );
                      update({ items: nextItems });
                    }}
                    className="w-4 h-6 rounded-[3px] shrink-0"
                    style={{ backgroundColor: resolveColor(theme, item.color) }}
                  />
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => {
                      const nextItems = (w.items ?? []).map((it, i) =>
                        i === idx ? { ...it, label: e.target.value } : it
                      );
                      update({ items: nextItems }, false);
                    }}
                    className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                  />
                  {(w.items?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        update({ items: (w.items ?? []).filter((_, i) => i !== idx) })
                      }
                      className="p-1 text-neutral-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Bar Graph Channels */}
      {w.type === 'bar-graph' && (
        <div className="space-y-2 pt-2 border-t border-[#222632]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">Channels</span>
            <button
              type="button"
              onClick={() => {
                const bars = w.bars ?? [];
                update({
                  bars: [
                    ...bars,
                    {
                      label: `C${bars.length + 1}`,
                      value: 60,
                      color: COLOR_TOKENS[bars.length % COLOR_TOKENS.length],
                    },
                  ],
                });
              }}
              className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Add Bar
            </button>
          </div>
          <div className="space-y-1.5">
            {(w.bars ?? []).map((bar, idx) => (
              <div key={idx} className="flex items-center gap-1.5">
                <input
                  type="text"
                  value={bar.label}
                  onChange={(e) => {
                    const next = (w.bars ?? []).map((b, i) =>
                      i === idx ? { ...b, label: e.target.value } : b
                    );
                    update({ bars: next }, false);
                  }}
                  className="w-14 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code"
                />
                <input
                  type="range"
                  min={5}
                  max={100}
                  value={bar.value}
                  onChange={(e) => {
                    const next = (w.bars ?? []).map((b, i) =>
                      i === idx ? { ...b, value: Number(e.target.value) } : b
                    );
                    update({ bars: next }, false);
                  }}
                  className="flex-1 accent-[#FF9900]"
                />
                <span className="font-code text-[10px] text-neutral-400 w-7 text-right tabular-nums">
                  {bar.value}
                </span>
                {(w.bars?.length ?? 0) > 1 && (
                  <button
                    type="button"
                    onClick={() => update({ bars: (w.bars ?? []).filter((_, i) => i !== idx) })}
                    className="p-1 text-neutral-500 hover:text-red-400"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Status List Items */}
      {w.type === 'status-list' && (
        <div className="space-y-2 pt-2 border-t border-[#222632]">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-medium text-neutral-400">Status Rows</span>
            <button
              type="button"
              onClick={() => {
                const list = w.statusItems ?? [];
                update({
                  statusItems: [
                    ...list,
                    {
                      id: `st-${Date.now()}`,
                      label: `SUBSYSTEM ${list.length + 1}`,
                      value: 'NOMINAL',
                      status: 'nominal',
                      color: COLOR_TOKENS[list.length % COLOR_TOKENS.length],
                    },
                  ],
                });
              }}
              className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5"
            >
              <Plus className="w-3 h-3" /> Add Row
            </button>
          </div>
          <div className="space-y-1.5">
            {(w.statusItems ?? []).map((item, idx) => (
              <div key={item.id} className="space-y-1.5">
                <div className="flex items-center gap-1.5">
                  <input
                    type="text"
                    value={item.label}
                    onChange={(e) => {
                      const next = (w.statusItems ?? []).map((s, i) =>
                        i === idx ? { ...s, label: e.target.value } : s
                      );
                      update({ statusItems: next }, false);
                    }}
                    className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                  />
                  <input
                    type="text"
                    value={item.value}
                    onChange={(e) => {
                      const next = (w.statusItems ?? []).map((s, i) =>
                        i === idx ? { ...s, value: e.target.value } : s
                      );
                      update({ statusItems: next }, false);
                    }}
                    className="w-20 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code"
                  />
                  <button
                    type="button"
                    title={item.binding ? 'Edit data binding' : 'Bind to live data'}
                    onClick={() =>
                      setStatusBindingRow(statusBindingRow === item.id ? null : item.id)
                    }
                    className={`p-1 shrink-0 ${
                      item.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
                    }`}
                  >
                    <Link2 className="w-3 h-3" />
                  </button>
                  {(w.statusItems?.length ?? 0) > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        update({ statusItems: (w.statusItems ?? []).filter((_, i) => i !== idx) })
                      }
                      className="p-1 text-neutral-500 hover:text-red-400"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  )}
                </div>
                {statusBindingRow === item.id && (
                  <BindingSection
                    binding={item.binding}
                    onChange={(next) => {
                      const nextItems = (w.statusItems ?? []).map((s, i) =>
                        i === idx ? { ...s, binding: next } : s,
                      );
                      update({ statusItems: nextItems });
                    }}
                  />
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
};
