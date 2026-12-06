import React, { useMemo, useState } from 'react';
import { GripVertical, Plus, Search } from 'lucide-react';
import { CATEGORY_LABELS, WIDGET_CATALOG } from '../../data/catalog';
import { LcarsThemePalette, WidgetCategory, WidgetType } from '../../types/lcars';
import { WidgetMiniPreview } from '../lcars/WidgetMiniPreview';
import { PanelPinButton } from './PanelPinButton';

interface PaletteSidebarProps {
  theme: LcarsThemePalette;
  onQuickAdd: (type: WidgetType) => void;
  onStartCatalogDrag: (type: WidgetType) => void;
  onEndCatalogDrag: () => void;
  /** Docked open when true; auto-hides into the left edge when false. */
  pinned?: boolean;
  onTogglePin?: () => void;
}

const CATEGORIES: WidgetCategory[] = ['structure', 'controls', 'telemetry', 'displays'];

export const PaletteSidebar: React.FC<PaletteSidebarProps> = ({
  theme,
  onQuickAdd,
  onStartCatalogDrag,
  onEndCatalogDrag,
  pinned = true,
  onTogglePin,
}) => {
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return WIDGET_CATALOG;
    return WIDGET_CATALOG.filter(
      (item) =>
        item.name.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.type.toLowerCase().includes(q)
    );
  }, [query]);

  return (
    <aside className="w-[264px] shrink-0 bg-[#111318] border-r border-[#222632] flex flex-col h-full overflow-hidden">
      <div className="p-3.5 border-b border-[#222632]">
        <div className="flex items-center justify-between mb-2.5">
          <h2 className="text-xs font-semibold text-neutral-200 tracking-wide">Components</h2>
          <span className="flex items-center gap-1">
            <span className="text-[11px] text-neutral-500 tabular-nums">{WIDGET_CATALOG.length} elements</span>
            {onTogglePin && (
              <PanelPinButton pinned={pinned} label="Components panel" onToggle={onTogglePin} />
            )}
          </span>
        </div>
        <div className="relative">
          <Search className="w-3.5 h-3.5 text-neutral-500 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter LCARS widgets..."
            aria-label="Filter LCARS widgets"
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md pl-8 pr-3 py-1.5 text-xs text-neutral-200 placeholder:text-neutral-500 focus:outline-none focus:border-[#FF9900]"
          />
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-3 py-3 space-y-5">
        {CATEGORIES.map((category) => {
          const items = filtered.filter((i) => i.category === category);
          if (items.length === 0) return null;

          return (
            <section key={category}>
              <h3 className="text-[11px] font-medium text-neutral-400 mb-2 px-1">
                {CATEGORY_LABELS[category]}
              </h3>
              <div className="space-y-1.5">
                {items.map((item) => (
                  <div
                    key={item.type}
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData('application/x-lcars-widget', item.type);
                      e.dataTransfer.effectAllowed = 'copy';
                      onStartCatalogDrag(item.type);
                    }}
                    onDragEnd={onEndCatalogDrag}
                    onClick={() => onQuickAdd(item.type)}
                    className="group flex items-center gap-2.5 p-2 rounded-lg bg-[#161922] border border-[#232836] hover:border-[#394156] hover:bg-[#1B1F2B] cursor-grab active:cursor-grabbing transition-colors select-none"
                    title="Drag onto canvas or click to add"
                  >
                    <WidgetMiniPreview type={item.type} theme={theme} />
                    <div className="flex-1 min-w-0">
                      <div className="text-xs font-medium text-neutral-100 truncate leading-tight">
                        {item.name}
                      </div>
                      <div className="text-[11px] text-neutral-500 truncate mt-0.5 leading-tight">
                        {item.defaultColSpan}×{item.defaultRowSpan} · {item.description}
                      </div>
                    </div>
                    <div className="flex items-center text-neutral-500 group-hover:text-neutral-200 shrink-0">
                      <Plus className="w-3.5 h-3.5 hidden group-hover:block" />
                      <GripVertical className="w-3.5 h-3.5 block group-hover:hidden opacity-60" />
                    </div>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {filtered.length === 0 && (
          <div className="text-center py-8 px-3">
            <p className="text-xs text-neutral-400">No widgets match "{query}".</p>
            <button
              type="button"
              onClick={() => setQuery('')}
              className="mt-2 text-xs text-[#FF9900] hover:underline"
            >
              Clear filter
            </button>
          </div>
        )}
      </div>
    </aside>
  );
};
