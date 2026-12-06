import React from 'react';
import { LcarsThemePalette, WidgetType } from '../../types/lcars';
import { starfleetEmblemUrl } from '../../utils/assets';
import { DPAD_SEGMENT_IDS, DPAD_SEGMENT_PATHS } from '../../utils/dpad';
import { ALERT_SHIELD_PATH } from '../../utils/alertSymbol';

interface WidgetMiniPreviewProps {
  type: WidgetType;
  theme: LcarsThemePalette;
}

export const WidgetMiniPreview: React.FC<WidgetMiniPreviewProps> = ({ type, theme }) => {
  const c1 = theme.colors.primary;
  const c2 = theme.colors.secondary;
  const c3 = theme.colors.info;
  const c4 = theme.colors.accent;

  return (
    <div className="w-10 h-7 rounded-[5px] bg-black border border-[#242834] flex items-center justify-center p-1 shrink-0 overflow-hidden">
      {type === 'elbow' && (
        <svg viewBox="0 0 32 20" className="w-full h-full">
          <path d="M0 10 Q0 0 10 0 L32 0 L32 7 L14 7 Q10 7 10 11 L10 20 L0 20 Z" fill={c1} />
        </svg>
      )}
      {type === 'bar' && (
        <div className="w-full h-2.5 flex items-center gap-0.5">
          <div className="flex-1 h-full rounded-l-full" style={{ backgroundColor: c1 }} />
          <div className="w-2 h-full rounded-r-full" style={{ backgroundColor: c2 }} />
        </div>
      )}
      {type === 'text-bar' && (
        <div className="w-full h-2.5 flex items-center gap-0.5">
          <div className="w-1.5 h-full rounded-l-full" style={{ backgroundColor: c2 }} />
          <span className="font-lcars text-[7px] font-bold leading-none" style={{ color: c1 }}>
            HDR
          </span>
          <div className="flex-1 h-full" style={{ backgroundColor: c1 }} />
          <div className="w-1.5 h-full rounded-r-full" style={{ backgroundColor: c2 }} />
        </div>
      )}
      {type === 'bar-panel' && (
        <div className="w-full h-2 flex items-center gap-[1.5px]">
          <div className="w-3 h-full" style={{ backgroundColor: c1 }} />
          <div className="w-1 h-full" style={{ backgroundColor: c4 }} />
          <div className="w-1.5 h-full" style={{ backgroundColor: c2 }} />
          <div className="flex-1 h-full" style={{ backgroundColor: c3 }} />
        </div>
      )}
      {type === 'cap' && <div className="w-6 h-3 rounded-full" style={{ backgroundColor: c2 }} />}
      {type === 'button' && (
        <div className="w-8 h-3.5 rounded-full flex items-center justify-end pr-1" style={{ backgroundColor: c1 }}>
          <div className="w-2.5 h-1 bg-black/70 rounded-full" />
        </div>
      )}
      {type === 'flatside-button' && (
        <div className="w-8 h-3.5 rounded-r-full flex overflow-hidden" style={{ backgroundColor: c2 }}>
          <div className="w-1.5 h-full" style={{ backgroundColor: c1 }} />
          <div className="w-0.5 h-full bg-black" />
        </div>
      )}
      {type === 'button-group' && (
        <div className="w-6 h-full flex flex-col gap-0.5 justify-center">
          <div className="h-1.5 w-full" style={{ backgroundColor: c1 }} />
          <div className="h-1.5 w-full" style={{ backgroundColor: c2 }} />
          <div className="h-1.5 w-full" style={{ backgroundColor: c3 }} />
        </div>
      )}
      {type === 'keypad' && (
        <div className="w-full h-full flex gap-0.5 p-0.5">
          <div className="w-1 h-full" style={{ backgroundColor: c2 }} />
          <div className="flex-1 grid grid-cols-2 gap-0.5">
            {[1, 2, 3, 4].map((k) => (
              <div key={k} className="border" style={{ borderColor: c1 }} />
            ))}
          </div>
        </div>
      )}
      {type === 'slider' && (
        <div className="w-full h-2.5 flex gap-0.5 items-center">
          {[1, 2, 3, 4, 5].map((i) => (
            <div key={i} className="flex-1 h-2 rounded-[1px]" style={{ backgroundColor: i <= 3 ? c3 : '#222' }} />
          ))}
        </div>
      )}
      {type === 'toggle' && (
        <div className="w-8 h-3.5 rounded-full border flex items-center justify-end p-0.5" style={{ borderColor: c4 }}>
          <div className="w-3.5 h-2 rounded-full" style={{ backgroundColor: c4 }} />
        </div>
      )}
      {type === 'accordion' && (
        <div className="w-full flex flex-col gap-1">
          <div className="w-full h-1.5 rounded-full flex overflow-hidden" style={{ backgroundColor: c4 }}>
            <div className="w-2 h-full" style={{ backgroundColor: c1 }} />
          </div>
          <div className="w-full h-1.5 rounded-full flex overflow-hidden" style={{ backgroundColor: c2 }}>
            <div className="w-2 h-full" style={{ backgroundColor: c3 }} />
          </div>
        </div>
      )}
      {type === 'readout' && (
        <div className="w-full h-full border rounded-[3px] flex flex-col overflow-hidden" style={{ borderColor: c4 }}>
          <div className="h-1.5 w-full" style={{ backgroundColor: c4 }} />
          <div className="flex-1 flex items-center justify-center">
            <div className="w-4 h-1.5 rounded-[1px]" style={{ backgroundColor: c1 }} />
          </div>
        </div>
      )}
      {type === 'bar-graph' && (
        <div className="w-full h-full flex items-end gap-0.5 px-0.5 pb-0.5">
          <div className="flex-1 h-[85%]" style={{ backgroundColor: c1 }} />
          <div className="flex-1 h-[55%]" style={{ backgroundColor: c3 }} />
          <div className="flex-1 h-[95%]" style={{ backgroundColor: c2 }} />
          <div className="flex-1 h-[40%]" style={{ backgroundColor: c4 }} />
        </div>
      )}
      {type === 'gauge' && (
        <svg viewBox="0 0 24 20" className="w-full h-full">
          <path d="M4 16 A9 9 0 1 1 20 16" fill="none" stroke="#222" strokeWidth="3" />
          <path d="M4 16 A9 9 0 0 1 17 6" fill="none" stroke={c3} strokeWidth="3" />
        </svg>
      )}
      {type === 'cascade' && (
        <div className="w-full grid grid-cols-3 gap-0.5 px-0.5">
          {[c1, c3, c4, c4, c1, c3].map((col, idx) => (
            <div key={idx} className="h-1 rounded-[1px]" style={{ backgroundColor: col }} />
          ))}
        </div>
      )}
      {type === 'status-list' && (
        <div className="w-full flex flex-col gap-1 px-0.5">
          {[c1, c2, c3].map((col, idx) => (
            <div key={idx} className="flex items-center gap-1">
              <div className="w-2 h-1 rounded-full" style={{ backgroundColor: col }} />
              <div className="flex-1 h-0.5 bg-neutral-600" />
            </div>
          ))}
        </div>
      )}
      {type === 'bullet-list' && (
        <div className="w-full flex flex-col gap-1 px-0.5">
          {[c1, c3].map((col, idx) => (
            <div key={idx} className="flex items-center gap-1">
              <div className="w-2.5 h-1.5 rounded-full" style={{ backgroundColor: col }} />
              <div className="flex-1 h-0.5 bg-neutral-500" />
            </div>
          ))}
        </div>
      )}
      {type === 'image-frame' && (
        <div className="w-full h-full rounded-tl-md rounded-bl-md border-l-4 border-t-2 border-b-2 flex items-center justify-center" style={{ borderColor: c4 }}>
          <div className="w-3 h-3 rounded-full border" style={{ borderColor: c3 }} />
        </div>
      )}
      {type === 'emblem' && (
        <img
          src={starfleetEmblemUrl()}
          alt=""
          className="h-5 w-5 object-contain"
        />
      )}
      {type === 'schematic' && (
        <svg viewBox="0 0 32 20" className="w-full h-full">
          <ellipse cx="10" cy="8" rx="7" ry="3.5" fill="none" stroke={c3} strokeWidth="1.5" />
          <path d="M14 11 L26 14" stroke={c1} strokeWidth="2" />
          <line x1="18" y1="6" x2="29" y2="6" stroke={c2} strokeWidth="2" />
        </svg>
      )}
      {type === 'clock' && (
        <span className="font-code text-[8px] font-bold" style={{ color: c4 }}>
          14:20
        </span>
      )}
      {type === 'heading' && (
        <span className="font-lcars text-[10px] font-bold leading-none" style={{ color: c1 }}>
          LCARS
        </span>
      )}
      {type === 'blockquote' && (
        <div className="w-full h-full flex items-center gap-1 px-1">
          <div className="w-1 h-4 rounded-full" style={{ backgroundColor: c2 }} />
          <div className="flex-1 space-y-1">
            <div className="h-0.5 w-full bg-neutral-400" />
            <div className="h-0.5 w-2/3 bg-neutral-600" />
          </div>
        </div>
      )}
      {/* Phase 3 (§3.1): simplified power-flow — two nodes, one dashed edge. */}
      {type === 'power-flow' && (
        <svg viewBox="0 0 40 28" className="w-full h-full">
          <path
            d="M 12 8 L 20 8 L 20 20 L 28 20"
            fill="none"
            stroke={c1}
            strokeWidth="3"
            strokeDasharray="4 3"
            className="animate-flow-dash"
          />
          <rect x="2" y="3" width="16" height="10" rx="2" fill="#050507" stroke={c1} strokeWidth="1.2" />
          <rect x="22" y="15" width="16" height="10" rx="2" fill="#050507" stroke={c2} strokeWidth="1.2" />
          <text x="10" y="10" textAnchor="middle" fill={c1} fontSize="5" fontWeight="700">
            SOLAR
          </text>
          <text x="30" y="22" textAnchor="middle" fill={c2} fontSize="5" fontWeight="700">
            LOAD
          </text>
        </svg>
      )}
      {/* Generic power node (mini-plan Phase 1): one box, one big value. */}
      {type === 'power-node' && (
        <div className="w-full h-full flex flex-col items-center justify-center">
          <div className="text-[5px] font-bold tracking-widest" style={{ color: c3 }}>
            SOLAR
          </div>
          <div className="text-[14px] leading-none font-bold" style={{ color: c1 }}>
            4.82<span className="text-[7px]"> kW</span>
          </div>
        </div>
      )}
      {/* Flow line (mini-plan Phase 2): one L-route with a dash overlay. */}
      {type === 'flow-line' && (
        <svg viewBox="0 0 40 28" className="w-full h-full">
          <path
            d="M 4 8 L 20 8 L 20 20 L 36 20"
            fill="none"
            stroke={c1}
            strokeWidth="3"
            strokeLinecap="round"
          />
          <path
            d="M 4 8 L 20 8 L 20 20 L 36 20"
            fill="none"
            stroke={c4}
            strokeWidth="3"
            strokeLinecap="round"
            strokeDasharray="4 3"
            className="animate-flow-dash"
          />
        </svg>
      )}
      {/* Phase 3 (§3.3): hero readout — one giant number, unit beside it. */}
      {type === 'hero-readout' && (
        <div className="w-full h-full flex flex-col items-center justify-center">
          <div className="text-[5px] font-bold tracking-widest" style={{ color: c3 }}>
            BATTERY
          </div>
          <div className="text-[20px] leading-none font-bold" style={{ color: c1 }}>
            84<span className="text-[10px]">%</span>
          </div>
        </div>
      )}
      {/* Phase 3 (§3.4): status strip — two cells + clock. */}
      {type === 'status-strip' && (
        <div className="w-full h-full flex items-center gap-1 px-0.5">
          <span className="w-1.5 h-1.5 rounded-full shrink-0" style={{ backgroundColor: c3 }} />
          <span className="text-[6px] font-bold tracking-wider" style={{ color: c1 }}>
            NORMAL
          </span>
          <span className="ml-auto text-[6px] font-mono" style={{ color: c2 }}>
            12:00
          </span>
        </div>
      )}
      {/* D-pad (borrowed from LCARdS): the nine segments, arms in the
          primary colour, centre in the accent. */}
      {type === 'dpad' && (
        <svg viewBox="0 0 80 80" className="h-full aspect-square">
          {DPAD_SEGMENT_IDS.map((id) => (
            <path
              key={id}
              d={DPAD_SEGMENT_PATHS[id]}
              fill={id === 'center' ? c4 : c1}
            />
          ))}
        </svg>
      )}
      {/* Alert symbol (borrowed from LCARdS): the shield outline in
          the alert colour. */}
      {type === 'alert-symbol' && (
        <svg viewBox="0 0 100 73.49" className="h-full">
          <path d={ALERT_SHIELD_PATH} fill={theme.colors.alert} />
        </svg>
      )}
      {/* Line / Area Chart (Phase 7, §3.5): a rising line over a
          filled area, like the real widget at thumbnail scale. */}
      {type === 'line-chart' && (
        <svg viewBox="0 0 48 28" className="w-full h-full" preserveAspectRatio="none">
          <path
            d="M 2 24 L 8 20 L 14 21 L 20 14 L 26 10 L 32 12 L 38 6 L 46 4 L 46 26 L 2 26 Z"
            fill={c1}
            fillOpacity={0.18}
          />
          <polyline
            points="2,24 8,20 14,21 20,14 26,10 32,12 38,6 46,4"
            fill="none"
            stroke={c1}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          <polyline
            points="2,26 10,23 18,24 26,20 34,21 42,17 46,16"
            fill="none"
            stroke={c3}
            strokeWidth={1.5}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        </svg>
      )}
    </div>
  );
};
