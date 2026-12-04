import React from 'react';
import { LayoutGrid, X } from 'lucide-react';
import { LAYOUT_TEMPLATES } from '../../data/templates';
import { LCARS_THEMES } from '../../data/themes';
import { LayoutDocument } from '../../types/lcars';

interface TemplatesModalProps {
  onClose: () => void;
  onSelectTemplate: (doc: LayoutDocument) => void;
}

export const TemplatesModal: React.FC<TemplatesModalProps> = ({
  onClose,
  onSelectTemplate,
}) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl bg-[#111318] border border-[#262B38] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#222632] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100">LCARS Layout Templates</h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Start from a pre-built LCARdS dashboard or an empty grid.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close templates modal"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-[#1E222E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 grid grid-cols-1 sm:grid-cols-2 gap-3.5 max-h-[70vh] overflow-y-auto">
          {LAYOUT_TEMPLATES.map((tpl) => {
            const theme = LCARS_THEMES[tpl.document.config.themeId];
            return (
              <button
                key={tpl.id}
                type="button"
                onClick={() => {
                  onSelectTemplate(JSON.parse(JSON.stringify(tpl.document)));
                  onClose();
                }}
                className="text-left p-4 rounded-xl bg-[#151821] border border-[#252B3A] hover:border-[#FF9900] transition-colors flex flex-col justify-between gap-3 group"
              >
                <div>
                  {/* Miniature LCARS bar strip */}
                  <div className="flex items-center gap-1.5 mb-3 h-3">
                    <div
                      className="w-8 h-full rounded-l-full"
                      style={{ backgroundColor: theme.colors.primary }}
                    />
                    <div
                      className="flex-1 h-full"
                      style={{ backgroundColor: theme.colors.secondary }}
                    />
                    <div
                      className="w-5 h-full rounded-r-full"
                      style={{ backgroundColor: theme.colors.info }}
                    />
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-neutral-100 group-hover:text-white">
                      {tpl.name}
                    </h3>
                    <LayoutGrid className="w-3.5 h-3.5 text-neutral-500 group-hover:text-[#FF9900] shrink-0" />
                  </div>
                  <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
                    {tpl.description}
                  </p>
                </div>
                <div className="text-[11px] text-neutral-500 pt-2 border-t border-[#222735]">
                  {tpl.summary}
                </div>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
};
