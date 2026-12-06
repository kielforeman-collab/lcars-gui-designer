import React, { useEffect, useId, useRef, useState } from 'react';
import {
  AlertTriangle,
  AlignCenterHorizontal,
  AlignCenterVertical,
  AlignEndHorizontal,
  AlignEndVertical,
  AlignHorizontalDistributeCenter,
  AlignStartHorizontal,
  AlignStartVertical,
  AlignVerticalDistributeCenter,
  ChevronsDown,
  ChevronsUp,
  Copy,
  Download,
  Eye,
  EyeOff,
  FileUp,
  Group,
  Link2,
  Lock,
  Plus,
  Trash2,
  Ungroup,
  Unlock,
  Upload,
  Volume2,
} from 'lucide-react';
import {
  COLOR_TOKENS,
  CUSTOM_THEME_TOKENS,
  LCARS_THEME_LIST,
  createCustomTheme,
  downloadCustomThemeJson,
  isValidHexColor,
  parseCustomThemeJson,
  resolveColor,
} from '../../data/themes';
import {
  CanvasConfig,
  CapStyle,
  CustomTheme,
  DpadSegment,
  DpadSegmentId,
  ElbowCorner,
  LcarsColorToken,
  LcarsThemeId,
  LcarsThemePalette,
  LcarsWidget,
  PowerFlowNodeKind,
  PowerFlowNodeState,
  PowerFlowPreset,
  SchematicPreset,
  SoundPreset,
  TypeScale,
  WidgetBinding,
  type BindingSource,
} from '../../types/lcars';
import {
  DEMO_SNAPSHOT,
  getPathValue,
  knownPathForBinding,
  knownPathsForSource,
} from '../../utils/bindings';
import { AlignMode, DistributeAxis, describeSubGridOffset, isOffMainGrid } from '../../utils/grid';
import {
  DPAD_SEGMENT_IDS,
  DPAD_SEGMENT_NAMES,
  resolveDpadSegments,
} from '../../utils/dpad';
import {
  ALERT_CONDITIONS,
  ALERT_CONDITION_NAMES,
  ALERT_CONDITION_PRESETS,
} from '../../utils/alertSymbol';
import type { AlertCondition } from '../../types/lcars';
import {
  canGroupSelection,
  groupChildren,
  groupIssues,
} from '../../utils/groups';
import { playLcarsTone } from '../../utils/sound';
import { starfleetEmblemUrl } from '../../utils/assets';
import { PanelPinButton } from './PanelPinButton';
import {
  FLOW_LINE_FACES,
  POWER_FLOW_KIND_LABELS,
  POWER_FLOW_NODE_STATES,
  POWER_FLOW_PRESETS,
  POWER_NODE_ROLE_PRESETS,
  STATUS_STRIP_MAX_ITEMS,
  flowLineReferencesValid,
  powerFlowPresetEdges,
  powerFlowPresetNodes,
  powerNodePresetPatch,
} from '../../utils/powerFlow';
import {
  LINE_CHART_MAX_SERIES,
  LINE_CHART_TIME_RANGES,
} from '../../utils/lineChart';
import type { LineChartTimeRange } from '../../types/lcars';
import {
  CANVAS_PRESETS,
  CUSTOM_PRESET_ID,
  TYPE_STEP_NAMES,
  TypeStepName,
  TypographyRole,
  WIDGET_TYPOGRAPHY_ROLES,
  ZONE_FILL_TYPES,
  applyCanvasPreset,
  computeCanvasPixelSize,
  detectCanvasPreset,
  fitsViewport,
  getThemeContrastIssues,
  getTypeScale,
  getTypeSteps,
  getWidgetReadabilityIssues,
  resolveTypography,
  zoneFillFontSize,
} from '../../utils/typography';
import {
  elbowIsDiagonalCap,
  elbowSupportsSegmented,
  resolveElbowRadii,
} from '../../utils/elbowGeometry';

interface InspectorSidebarProps {
  config: CanvasConfig;
  theme: LcarsThemePalette;
  selectedWidget: LcarsWidget | null;
  /** Full selection, in selection order (last = Inspector's widget). */
  selectedWidgets: LcarsWidget[];
  /** All widgets on the canvas — endpoint pickers need the full list. */
  widgets: LcarsWidget[];
  widgetCount: number;
  onUpdateConfig: (patch: Partial<CanvasConfig>) => void;
  onUpdateWidget: (id: string, patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onUpdateWidgets: (ids: string[], patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onDuplicateWidget: (id: string) => void;
  onDeleteWidgets: (ids: string[]) => void;
  onAlignWidgets: (mode: AlignMode) => void;
  onDistributeWidgets: (axis: DistributeAxis) => void;
  onReorderWidget: (id: string, direction: 'forward' | 'backward' | 'front' | 'back') => void;
  /** Group the given selection (mini-plan Phase 3). */
  onGroupWidgets: (ids: string[]) => void;
  /** Remove a group frame; its children stay where they are. */
  onUngroupWidget: (id: string) => void;
  /** Docked open when true; auto-hides into the right edge when false. */
  pinned?: boolean;
  onTogglePin?: () => void;
}

const CAP_STYLES: { value: CapStyle; label: string }[] = [
  { value: 'pill', label: 'Pill' },
  { value: 'left', label: 'Left Cap' },
  { value: 'right', label: 'Right Cap' },
  { value: 'square', label: 'Square' },
];

const ELBOW_VARIANT_GROUPS: { label: string; items: { value: ElbowCorner; label: string }[] }[] = [
  {
    label: 'Corner',
    items: [
      { value: 'top-left', label: 'Top Left' },
      { value: 'top-right', label: 'Top Right' },
      { value: 'bottom-left', label: 'Bottom Left' },
      { value: 'bottom-right', label: 'Bottom Right' },
    ],
  },
  {
    label: 'Contained — bar with elbows at both ends',
    items: [
      { value: 'header-contained', label: 'Header' },
      { value: 'footer-contained', label: 'Footer' },
    ],
  },
  {
    label: 'Open — plain bar, no arms',
    items: [
      { value: 'header-open', label: 'Header' },
      { value: 'footer-open', label: 'Footer' },
    ],
  },
  {
    label: 'Diagonal cap — straight cut, not curved',
    items: [
      { value: 'diagonal-cap-left', label: 'Top Left' },
      { value: 'diagonal-cap-right', label: 'Top Right' },
      { value: 'diagonal-cap-footer-left', label: 'Bottom Left' },
      { value: 'diagonal-cap-footer-right', label: 'Bottom Right' },
    ],
  },
];

const SCHEMATIC_PRESETS: { value: SchematicPreset; label: string }[] = [
  { value: 'msd', label: 'Starship MSD' },
  { value: 'warp-core', label: 'Warp Core' },
  { value: 'sensors', label: 'Sensor Grid' },
  { value: 'deck-plan', label: 'Habitat Plan' },
];

const SOUND_PRESETS: { value: SoundPreset; label: string }[] = [
  { value: 'beep1', label: 'Beep 1 (TNG Soft)' },
  { value: 'beep2', label: 'Beep 2 (Command)' },
  { value: 'beep3', label: 'Beep 3 (Confirm)' },
  { value: 'beep4', label: 'Beep 4 (Alert)' },
  { value: 'picard-key', label: 'Picard Keypad' },
];

const STARFLEET_EMBLEM_URL = starfleetEmblemUrl();

const ColorPickerRow: React.FC<{
  label: string;
  value: LcarsColorToken;
  theme: LcarsThemePalette;
  onChange: (token: LcarsColorToken) => void;
}> = ({ label, value, theme, onChange }) => (
  <div>
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[11px] font-medium text-neutral-400">{label}</span>
      <span className="text-[11px] text-neutral-500">{theme.colorLabels[value]}</span>
    </div>
    <div className="grid grid-cols-8 gap-1.5">
      {COLOR_TOKENS.map((token) => {
        const hex = resolveColor(theme, token);
        const active = value === token;
        return (
          <button
            key={token}
            type="button"
            title={theme.colorLabels[token]}
            onClick={() => onChange(token)}
            className={`h-6 rounded-[4px] transition-transform ${
              active ? 'ring-2 ring-white scale-105' : 'hover:scale-105 opacity-85 hover:opacity-100'
            }`}
            style={{ backgroundColor: hex }}
          />
        );
      })}
    </div>
  </div>
);

const ROLE_FIELD: Record<TypographyRole, 'fontSize' | 'labelSize' | 'sublabelSize'> = {
  value: 'fontSize',
  label: 'labelSize',
  sublabel: 'sublabelSize',
};

const ROLE_LABEL: Record<TypographyRole, string> = {
  value: 'Value',
  label: 'Label',
  sublabel: 'Sublabel / code',
};

const TypographySection: React.FC<{
  widget: LcarsWidget;
  config: CanvasConfig;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ widget: w, config, theme, update }) => {
  const roles = WIDGET_TYPOGRAPHY_ROLES[w.type];
  const steps = getTypeSteps(getTypeScale(config));
  const typo = resolveTypography(w);
  const issues = getWidgetReadabilityIssues(w);
  const issueFor = (role: TypographyRole) => issues.find((i) => i.role === role);
  const supportsZoneFill = ZONE_FILL_TYPES.includes(w.type);
  const zoneHeight =
    w.type === 'text-bar'
      ? 34
      : w.rowSpan * config.rowHeight + (w.rowSpan - 1) * config.gap;
  const contrastIssue = getThemeContrastIssues(theme).find((i) => i.token === w.color);

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-neutral-400">Typography</span>
        <span className="text-[10px] text-neutral-500">Label default 16px</span>
      </div>

      {roles.map((role) => {
        const field = ROLE_FIELD[role];
        const explicit = w[field];
        const effective = typo[role];
        const issue = issueFor(role);
        return (
          <div key={role}>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[11px] text-neutral-400">
                {ROLE_LABEL[role]} · {effective}px
              </span>
              {explicit != null && (
                <button
                  type="button"
                  onClick={() => update({ [field]: undefined })}
                  className="text-[10px] text-[#FF9900] hover:underline"
                >
                  Reset to default
                </button>
              )}
            </div>
            <div className="flex items-center gap-1">
              <div className="flex-1 grid grid-cols-7 gap-1">
                {TYPE_STEP_NAMES.map((step: TypeStepName) => {
                  const px = steps[step];
                  const active = effective === px;
                  return (
                    <button
                      key={step}
                      type="button"
                      title={`${step} · ${px}px`}
                      onClick={() => update({ [field]: px })}
                      className={`py-1 text-[11px] rounded border tabular-nums transition-colors ${
                        active
                          ? 'bg-[#232838] border-[#FF9900] text-white'
                          : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                      }`}
                    >
                      {px}
                    </button>
                  );
                })}
              </div>
              <input
                type="number"
                min={1}
                max={500}
                value={effective}
                aria-label={`${ROLE_LABEL[role]} size in px`}
                onChange={(e) => {
                  const num = Number(e.target.value);
                  if (Number.isFinite(num) && num >= 1 && num <= 500) {
                    update({ [field]: Math.round(num) }, false);
                  }
                }}
                className="w-14 bg-[#0A0C10] border border-[#252A36] rounded-md px-1.5 py-1 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            {issue && (
              <p
                className={`text-[11px] mt-1 leading-relaxed ${
                  issue.severity === 'below-minimum' ? 'text-red-400' : 'text-amber-400'
                }`}
              >
                <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                {issue.message}
              </p>
            )}
          </div>
        );
      })}

      {supportsZoneFill && (
        <div className="grid grid-cols-2 gap-2">
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">
              Fill height (% of zone)
            </span>
            <input
              type="number"
              min={1}
              max={100}
              value={w.fontSizePercent ?? ''}
              placeholder="—"
              onChange={(e) => {
                const num = Number(e.target.value);
                update(
                  { fontSizePercent: num >= 1 && num <= 100 ? Math.round(num) : undefined },
                  false
                );
              }}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
            />
          </label>
          <label className="block">
            <span className="block text-[11px] text-neutral-400 mb-1">
              Stretch width (% of zone)
            </span>
            <input
              type="number"
              min={1}
              max={100}
              value={w.stretch ?? ''}
              placeholder="—"
              onChange={(e) => {
                const num = Number(e.target.value);
                update(
                  { stretch: num >= 1 && num <= 100 ? Math.round(num) : undefined },
                  false
                );
              }}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
            />
          </label>
          {w.fontSizePercent != null && (
            <p className="col-span-2 text-[11px] text-neutral-500 tabular-nums">
              Zone-fill label ≈ {Math.round(zoneFillFontSize(zoneHeight, w.fontSizePercent))}px
              in a {zoneHeight}px zone
            </p>
          )}
        </div>
      )}

      <div className="grid grid-cols-3 gap-2">
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Line height</span>
          <input
            type="number"
            min={0.5}
            max={3}
            step={0.05}
            value={w.lineHeight ?? ''}
            placeholder="—"
            onChange={(e) => {
              const num = Number(e.target.value);
              update(
                { lineHeight: num >= 0.5 && num <= 3 ? num : undefined },
                false
              );
            }}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Weight</span>
          <select
            value={w.fontWeight ?? ''}
            onChange={(e) =>
              update({
                fontWeight:
                  e.target.value === ''
                    ? undefined
                    : (Number(e.target.value) as 400 | 600 | 700),
              })
            }
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
          >
            <option value="">Default</option>
            <option value={400}>400</option>
            <option value={600}>600</option>
            <option value={700}>700</option>
          </select>
        </label>
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Tracking (px)</span>
          <input
            type="number"
            min={-5}
            max={50}
            step={0.5}
            value={w.letterSpacing ?? ''}
            placeholder="—"
            onChange={(e) => {
              const num = Number(e.target.value);
              update(
                { letterSpacing: num >= -5 && num <= 50 ? num : undefined },
                false
              );
            }}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
      </div>

      {contrastIssue && (
        <p className="text-[11px] text-amber-400 leading-relaxed">
          <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
          Primary colour {contrastIssue.token} ({contrastIssue.tokenHex}) vs text-on-block:{' '}
          {contrastIssue.ratio.toFixed(2)}:1 — below WCAG AA 4.5:1.
        </p>
      )}
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Sizes are freely adjustable — warnings below 16px (readability) and below 12px
        (accessibility) never block.
      </p>
    </div>
  );
};

/**
 * Custom theme editor (Phase 4, §4.5). Duplicates a built-in theme into
 * an editable one saved with the layout document (not globally, so the
 * layout stays self-contained), edits the 8 colour tokens by hex, and
 * imports/exports the theme as JSON for sharing with OpenSolarPi.
 * Text inputs commit on blur/Enter so typing doesn't flood history.
 */
const CustomThemeEditor: React.FC<{
  config: CanvasConfig;
  theme: LcarsThemePalette;
  onUpdateConfig: (patch: Partial<CanvasConfig>) => void;
}> = ({ config, theme, onUpdateConfig }) => {
  const custom = config.customTheme ?? null;
  const [nameDraft, setNameDraft] = useState(custom?.name ?? '');
  const [tokenDrafts, setTokenDrafts] = useState<Record<LcarsColorToken, string>>(
    () => (custom ? { ...custom.colors } : ({} as Record<LcarsColorToken, string>)),
  );
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  // Resync the drafts when a different custom theme is loaded.
  useEffect(() => {
    setNameDraft(custom?.name ?? '');
    setTokenDrafts(custom ? { ...custom.colors } : ({} as Record<LcarsColorToken, string>));
  }, [custom?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!custom) {
    return (
      <div className="pt-2 border-t border-[#222632]">
        <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
          Custom Theme
        </span>
        <button
          type="button"
          onClick={() => {
            const created = createCustomTheme(theme, `${theme.name} (custom)`);
            onUpdateConfig({ customTheme: created, themeId: 'custom' });
          }}
          className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] transition-colors"
        >
          Duplicate “{theme.name}” as a custom theme
        </button>
        <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
          A custom theme lives on this layout, so the layout file carries it.
        </p>
      </div>
    );
  }

  const commitToken = (token: LcarsColorToken, value: string) => {
    if (!isValidHexColor(value)) {
      setError(`"${value}" is not a #rrggbb hex colour — ${token} unchanged.`);
      setTokenDrafts((d) => ({ ...d, [token]: custom.colors[token] }));
      return;
    }
    setError(null);
    onUpdateConfig({
      customTheme: { ...custom, colors: { ...custom.colors, [token]: value.trim() } },
    });
  };

  return (
    <div className="pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
        Custom Theme
      </span>
      <div className="space-y-2">
        <div>
          <label className="block text-[11px] text-neutral-500 mb-1">Name</label>
          <input
            type="text"
            value={nameDraft}
            onChange={(e) => setNameDraft(e.target.value)}
            onBlur={() => {
              const name = nameDraft.trim();
              if (name) onUpdateConfig({ customTheme: { ...custom, name } });
              else setNameDraft(custom.name);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
            }}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
          />
        </div>
        {CUSTOM_THEME_TOKENS.map((token) => {
          const draft = tokenDrafts[token] ?? custom.colors[token];
          const valid = isValidHexColor(draft);
          return (
            <div key={token} className="flex items-center gap-2">
              <span
                className="w-4 h-4 rounded-[3px] shrink-0 border border-white/20"
                style={{ backgroundColor: valid ? draft : custom.colors[token] }}
                title={custom.colorLabels[token]}
              />
              <span className="text-[11px] text-neutral-400 w-16 shrink-0 capitalize">
                {token}
              </span>
              <input
                type="text"
                value={draft}
                onChange={(e) =>
                  setTokenDrafts((d) => ({ ...d, [token]: e.target.value }))
                }
                onBlur={() => commitToken(token, draft)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') (e.target as HTMLInputElement).blur();
                }}
                aria-label={`${token} hex colour`}
                className={`flex-1 min-w-0 bg-[#0A0C10] border rounded-md px-2 py-1 text-xs font-code tabular-nums focus:outline-none ${
                  valid
                    ? 'border-[#252A36] text-neutral-100 focus:border-[#FF9900]'
                    : 'border-red-500/60 text-red-300'
                }`}
              />
            </div>
          );
        })}
        {error && (
          <p className="text-[11px] text-red-400 leading-relaxed" role="alert">
            {error}
          </p>
        )}
        <div className="flex flex-wrap items-center gap-1.5 pt-1">
          <button
            type="button"
            onClick={() => onUpdateConfig({ themeId: 'custom' })}
            disabled={config.themeId === 'custom'}
            className="px-2 py-1 text-xs rounded-md border border-[#FF9900] bg-[#232838] text-white disabled:opacity-50 disabled:pointer-events-none"
          >
            Apply Custom Theme
          </button>
          <button
            type="button"
            onClick={() => downloadCustomThemeJson(custom)}
            title="Export this theme as JSON (shareable with OpenSolarPi)"
            className="px-2 py-1 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            Export
          </button>
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            title="Import a theme JSON file"
            className="px-2 py-1 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center gap-1"
          >
            <Upload className="w-3 h-3" />
            Import
          </button>
          <input
            ref={fileRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={async (e) => {
              const file = e.target.files?.[0];
              if (!file) return;
              try {
                const imported = parseCustomThemeJson(await file.text());
                onUpdateConfig({ customTheme: imported, themeId: 'custom' });
                setError(null);
              } catch (err) {
                setError(err instanceof Error ? err.message : 'Could not import that theme.');
              }
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => {
              if (config.themeId === 'custom') {
                onUpdateConfig({ customTheme: undefined, themeId: 'classic' });
              } else {
                onUpdateConfig({ customTheme: undefined });
              }
            }}
            title="Delete the custom theme"
            className="px-2 py-1 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-400 hover:text-red-400 inline-flex items-center gap-1"
          >
            <Trash2 className="w-3 h-3" />
            Delete
          </button>
        </div>
        <p className="text-[11px] text-neutral-500 leading-relaxed">
          Contrast for text-on-block is checked like the built-ins (see the
          warning above when a pair fails WCAG AA).
        </p>
      </div>
    </div>
  );
};

/** Elbow section (Phase 2, §3.2/§4.6): variant, bar sizes, true two-arc curve controls. */
const ElbowSection: React.FC<{
  w: LcarsWidget;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, update }) => {
  const variant = w.corner ?? 'top-left';
  const barH = Math.max(16, Math.min(64, w.elbowBarSize ?? 28));
  const pilW = Math.max(64, Math.min(220, w.elbowPillarSize ?? 124));
  const classic = resolveElbowRadii(pilW, barH);
  const outer = w.elbowOuterCurve ?? classic.outer;
  const inner = w.elbowInnerCurve ?? classic.inner;
  const segmented = w.elbowStyle === 'segmented';
  const canSegment = elbowSupportsSegmented(variant);
  const isDiagonal = elbowIsDiagonalCap(variant);

  const sliderRow = (
    label: string,
    value: number,
    min: number,
    max: number,
    isAuto: boolean,
    onChange: (v: number) => void,
    onAuto: () => void,
    showAuto = true,
  ) => (
    <div>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[11px] text-neutral-400">{label}</span>
        <span className="flex items-center gap-1.5">
          <span className="text-[11px] text-neutral-300 tabular-nums">
            {value} px{isAuto ? ' (auto)' : ''}
          </span>
          {showAuto && !isAuto && (
            <button
              type="button"
              onClick={onAuto}
              className="text-[10px] text-[#FF9900] hover:underline"
            >
              Auto
            </button>
          )}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        className="w-full accent-[#FF9900]"
      />
    </div>
  );

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <div>
        <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
          Variant
        </span>
        {ELBOW_VARIANT_GROUPS.map((group) => (
          <div key={group.label} className="mb-2 last:mb-0">
            <span className="block text-[10px] text-neutral-500 mb-1">{group.label}</span>
            <div className="grid grid-cols-2 gap-1.5">
              {group.items.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => update({ corner: c.value })}
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    variant === c.value
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Bar Height (px)</span>
          <input
            type="number"
            min={16}
            max={64}
            value={w.elbowBarSize ?? 28}
            onChange={(e) => update({ elbowBarSize: Number(e.target.value) || 28 })}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
        <label className="block">
          <span className="block text-[11px] text-neutral-400 mb-1">Pillar Width (px)</span>
          <input
            type="number"
            min={64}
            max={220}
            value={w.elbowPillarSize ?? 124}
            onChange={(e) => update({ elbowPillarSize: Number(e.target.value) || 124 })}
            className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs tabular-nums"
          />
        </label>
      </div>
      <div className="space-y-2.5">
        {sliderRow(
          'Outer Curve',
          outer,
          0,
          120,
          w.elbowOuterCurve == null,
          (v) => update({ elbowOuterCurve: v }, false),
          () => update({ elbowOuterCurve: undefined }),
        )}
        {sliderRow(
          'Inner Curve',
          inner,
          0,
          60,
          w.elbowInnerCurve == null,
          (v) => update({ elbowInnerCurve: v }, false),
          () => update({ elbowInnerCurve: undefined }),
        )}
        <p className="text-[11px] text-neutral-500 leading-relaxed">
          Classic rule: outer = half the pillar ({classic.outer} px), inner = half the
          outer ({classic.inner} px). Auto follows the bars; drag to override.
        </p>
      </div>
      <div>
        <button
          type="button"
          disabled={!canSegment}
          onClick={() => update({ elbowStyle: segmented ? 'simple' : 'segmented' })}
          className={`w-full px-2 py-1.5 text-xs rounded-md border transition-colors ${
            segmented
              ? 'bg-[#232838] border-[#FF9900] text-white'
              : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
          } disabled:opacity-40 disabled:cursor-not-allowed`}
        >
          Segmented (double elbow){segmented ? ' — on' : ' — off'}
        </button>
        {!canSegment && (
          <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">
            Segmented applies to corner and diagonal-cap variants only (LCARdS).
          </p>
        )}
        {segmented && canSegment && (
          <div className="mt-2.5">
            {sliderRow(
              'Gap',
              w.elbowGap ?? 4,
              0,
              50,
              false,
              (v) => update({ elbowGap: v }, false),
              () => update({ elbowGap: undefined }),
              false,
            )}
            <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">
              Inner elbow colour is the Secondary colour.
            </p>
          </div>
        )}
      </div>
      {isDiagonal && (
        <div>
          <div className="flex items-center justify-between mb-1">
            <span className="text-[11px] text-neutral-400">Diagonal Angle</span>
            <span className="text-[11px] text-neutral-300 tabular-nums">
              {w.elbowDiagonalAngle ?? 45}°
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={90}
            value={w.elbowDiagonalAngle ?? 45}
            onChange={(e) => update({ elbowDiagonalAngle: Number(e.target.value) }, false)}
            className="w-full accent-[#FF9900]"
          />
          <p className="text-[11px] text-neutral-500 leading-relaxed mt-1">
            45° cuts evenly; a smaller angle runs the cut further along the bar.
          </p>
        </div>
      )}
    </div>
  );
};

/** Power-flow section (Phase 3, §3.1): preset picker, node editor, edge editor. */
const PowerFlowSection: React.FC<{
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
const PowerNodeSection: React.FC<{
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
        <input
          type="text"
          value={w.powerNodeModel ?? ''}
          onChange={(e) => update({ powerNodeModel: e.target.value }, false)}
          placeholder="RX-12K"
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        Known models (RX-12K) show their nameplate spec lines. Unknown
        models get no spec lines — specs are never invented.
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
const AlertSymbolSection: React.FC<{
  w: LcarsWidget;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, update }) => {
  const condition = w.alertCondition ?? 'red';
  const preset = ALERT_CONDITION_PRESETS[condition];
  const selectCls =
    'bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]';
  const inputCls =
    'flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs';

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        Alert Symbol
      </span>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        The LCARS alert shield: 12 bars sweep in from the top and bottom
        caps and converge on the centre. The condition sets the colours
        and the default texts; red follows the theme&apos;s alert colour.
        Band shows the same alert as a row of flashing dashes across
        the cell with the emblem in the middle — use a wide, short
        cell for the full-width look.
      </p>

      <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Display</span>
        <select
          value={w.alertDisplay ?? 'symbol'}
          onChange={(e) =>
            update({
              alertDisplay: e.target.value as 'symbol' | 'band',
            })
          }
          title="Symbol: the shield alone. Band: a row of flashing dashes with the emblem in the middle"
          className={selectCls}
        >
          <option value="symbol">Symbol</option>
          <option value="band">Band</option>
        </select>
      </label>

      {(w.alertDisplay ?? 'symbol') === 'band' && (
        <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
          <span>Animation</span>
          <select
            value={w.alertBandStyle ?? 'sweep'}
            onChange={(e) =>
              update({
                alertBandStyle: e.target.value as 'sweep' | 'crawl',
              })
            }
            title="Sweep: dashes flash and swell in height as the flash passes. Crawl: fixed-height dashes, only the colour crawls along the band — the original LCARdS look"
            className={selectCls}
          >
            <option value="sweep">Sweep</option>
            <option value="crawl">Crawl</option>
          </select>
        </label>
      )}

      <label className="flex items-center justify-between gap-2 text-xs text-neutral-300">
        <span>Condition</span>
        <select
          value={condition}
          onChange={(e) => {
            const next = e.target.value as AlertCondition;
            const nextPreset = ALERT_CONDITION_PRESETS[next];
            update({
              alertCondition: next,
              alertText: nextPreset.alertText,
              subText: nextPreset.subText,
            });
          }}
          title="Condition preset — re-applies the preset colours and texts"
          className={selectCls}
        >
          {ALERT_CONDITIONS.map((c) => (
            <option key={c} value={c}>
              {ALERT_CONDITION_NAMES[c]}
            </option>
          ))}
        </select>
      </label>

      <label className="flex items-center gap-1.5 text-xs text-neutral-300">
        <span className="w-[74px] shrink-0 text-[11px] text-neutral-400">
          Alert text
        </span>
        <input
          type="text"
          value={w.alertText ?? preset.alertText}
          onChange={(e) => update({ alertText: e.target.value }, false)}
          title="Top line inside the shield"
          className={inputCls}
        />
      </label>

      <label className="flex items-center gap-1.5 text-xs text-neutral-300">
        <span className="w-[74px] shrink-0 text-[11px] text-neutral-400">
          Sub text
        </span>
        <input
          type="text"
          value={w.subText ?? preset.subText}
          onChange={(e) => update({ subText: e.target.value }, false)}
          title="Lower line inside the shield"
          className={inputCls}
        />
      </label>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Animate bar sweep</span>
        <input
          type="checkbox"
          checked={w.animated !== false}
          onChange={(e) => update({ animated: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <label className="block">
        <span className="flex items-center justify-between text-xs text-neutral-300">
          <span>Animation speed</span>
          <span className="text-neutral-500 tabular-nums">
            ×{w.alertSpeed ?? 1}
          </span>
        </span>
        <input
          type="range"
          min={0.25}
          max={4}
          step={0.25}
          value={w.alertSpeed ?? 1}
          disabled={w.animated === false}
          onChange={(e) => update({ alertSpeed: Number(e.target.value) })}
          className="w-full accent-[#FF9900] disabled:opacity-40"
        />
        <span className="flex items-center justify-between text-[11px] text-neutral-500">
          <span>slower</span>
          <span>faster</span>
        </span>
      </label>

      {(w.alertDisplay ?? 'symbol') === 'band' &&
        (w.alertBandStyle ?? 'sweep') === 'sweep' && (
        <label className="block">
          <span className="flex items-center justify-between text-xs text-neutral-300">
            <span>Dash grow</span>
            <span className="text-neutral-500 tabular-nums">
              ×{w.alertBandGrow ?? 2}
            </span>
          </span>
          <input
            type="range"
            min={1}
            max={4}
            step={0.5}
            value={w.alertBandGrow ?? 2}
            disabled={w.animated === false}
            onChange={(e) => update({ alertBandGrow: Number(e.target.value) })}
            title="How much each dash swells in height as the flash passes"
            className="w-full accent-[#FF9900] disabled:opacity-40"
          />
          <span className="flex items-center justify-between text-[11px] text-neutral-500">
            <span>subtle</span>
            <span>bold</span>
          </span>
        </label>
      )}
    </div>
  );
};

/**
 * D-pad section (borrowed from LCARdS — see src/utils/dpad.ts). Nine
 * fixed segments, one row each: label, active/inactive colours, demo
 * state, tap-action name, and a per-segment data binding (the same
 * Link2 expand pattern as the status-list rows). The Studio has no
 * runtime actions — the tap action is stored for the YAML export and
 * never executed here.
 */
const DpadSection: React.FC<{
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, theme, update }) => {
  const [bindingRow, setBindingRow] = useState<string | null>(null);
  const segments = resolveDpadSegments(w.dpadSegments);
  const patchSegment = (
    id: DpadSegmentId,
    patch: Partial<DpadSegment>,
    recordHistory = true,
  ) => {
    const next = segments.map((s) => (s.id === id ? { ...s, ...patch } : s));
    update({ dpadSegments: next }, recordHistory);
  };
  const selectCls =
    'bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]';

  return (
    <div className="space-y-3 pt-2 border-t border-[#222632]">
      <span className="block text-[11px] font-medium text-neutral-400">
        D-Pad Segments
      </span>
      <p className="text-[11px] text-neutral-500 leading-relaxed -mt-1">
        Nine fixed segments. A segment lights up from its binding
        (&ldquo;on&rdquo; / non-zero = active) or its demo Active flag
        when unbound. Tap actions are stored for the YAML export — the
        Studio never runs them.
      </p>

      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show segment labels</span>
        <input
          type="checkbox"
          checked={w.dpadShowLabels !== false}
          onChange={(e) => update({ dpadShowLabels: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>

      <div className="space-y-2">
        {DPAD_SEGMENT_IDS.map((id) => {
          const seg = segments.find((s) => s.id === id)!;
          return (
            <div key={id} className="space-y-1.5">
              <div className="flex items-center gap-1.5">
                <span className="w-[74px] shrink-0 text-[11px] text-neutral-400 truncate">
                  {DPAD_SEGMENT_NAMES[id]}
                </span>
                <input
                  type="text"
                  value={seg.label}
                  onChange={(e) =>
                    patchSegment(id, { label: e.target.value }, false)
                  }
                  title="Segment label (drawn inside the segment)"
                  className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs"
                />
                <button
                  type="button"
                  title={seg.binding ? 'Edit data binding' : 'Bind to live data'}
                  onClick={() =>
                    setBindingRow(bindingRow === id ? null : id)
                  }
                  className={`p-1 shrink-0 ${
                    seg.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
                  }`}
                >
                  <Link2 className="w-3 h-3" />
                </button>
              </div>
              <div className="flex items-center gap-1.5 pl-[82px]">
                <label className="flex items-center gap-1 text-[11px] text-neutral-500">
                  Active
                  <select
                    value={seg.color ?? ''}
                    onChange={(e) =>
                      patchSegment(id, {
                        color: (e.target.value || undefined) as DpadSegment['color'],
                      })
                    }
                    title="Fill when the segment is active (blank = widget colour)"
                    className={selectCls}
                  >
                    <option value="">Widget</option>
                    {COLOR_TOKENS.map((tok) => (
                      <option key={tok} value={tok}>
                        {theme.colorLabels[tok]}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex items-center gap-1 text-[11px] text-neutral-500">
                  Inactive
                  <select
                    value={seg.inactiveColor ?? ''}
                    onChange={(e) =>
                      patchSegment(id, {
                        inactiveColor: (e.target.value || undefined) as DpadSegment['inactiveColor'],
                      })
                    }
                    title="Fill when the segment is inactive (blank = muted)"
                    className={selectCls}
                  >
                    <option value="">Muted</option>
                    {COLOR_TOKENS.map((tok) => (
                      <option key={tok} value={tok}>
                        {theme.colorLabels[tok]}
                      </option>
                    ))}
                  </select>
                </label>
                <label
                  className="flex items-center gap-1 text-[11px] text-neutral-400 cursor-pointer ml-auto"
                  title="Demo state when the segment has no binding"
                >
                  <input
                    type="checkbox"
                    checked={seg.active ?? false}
                    onChange={(e) => patchSegment(id, { active: e.target.checked })}
                    className="accent-[#FF9900]"
                  />
                  Active
                </label>
              </div>
              {bindingRow === id && (
                <div className="pl-[82px] space-y-1.5">
                  <BindingSection
                    binding={seg.binding}
                    onChange={(next) => patchSegment(id, { binding: next })}
                  />
                  <label className="block">
                    <span className="block text-[11px] text-neutral-400 mb-1">
                      Tap action (stored for export — not run here)
                    </span>
                    <input
                      type="text"
                      value={seg.action ?? ''}
                      onChange={(e) =>
                        patchSegment(id, { action: e.target.value || undefined }, false)
                      }
                      placeholder="media_player.volume_up"
                      className="w-full bg-[#0A0C10] border border-[#252A36] rounded px-2 py-1 text-xs font-code"
                    />
                  </label>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/**
 * Flow line section (mini-plan Phase 2). Endpoint pickers (any other
 * widget on the canvas) + connector faces, width, animation speed and
 * colours. The line follows its endpoints — the Grid Geometry above
 * only positions the dangling-endpoint warning chip. Colours default
 * from the source widget (its kind colours for a power node); "Auto"
 * clears the override. A dangling line warns here, never errors.
 */
const FlowLineSection: React.FC<{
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
const GroupSection: React.FC<{
  w: LcarsWidget;
  widgets: LcarsWidget[];
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
  onUngroupWidget: (id: string) => void;
}> = ({ w, widgets, theme, update, onUngroupWidget }) => {
  const children = groupChildren(w, widgets);
  const issues = groupIssues(w, widgets);
  const byId = new Map(widgets.map((cand) => [cand.id, cand]));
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
const StatusStripSection: React.FC<{
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, theme, update }) => {
  const items = w.stripItems ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return (
    <div className="space-y-2 pt-2 border-t border-[#222632]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-neutral-400">
          Strip Items (max {STATUS_STRIP_MAX_ITEMS})
        </span>
        <button
          type="button"
          disabled={items.length >= STATUS_STRIP_MAX_ITEMS}
          onClick={() => {
            update({
              stripItems: [
                ...items,
                {
                  id: `st-${Date.now()}`,
                  label: 'STATE',
                  value: 'NORMAL',
                  status: 'nominal' as const,
                  color: COLOR_TOKENS[items.length % COLOR_TOKENS.length],
                },
              ],
            });
          }}
          className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5 disabled:opacity-40"
        >
          <Plus className="w-3 h-3" /> Add
        </button>
      </div>
      {items.map((item, idx) => (
        <div key={item.id} className="space-y-1.5">
          <div className="flex items-center gap-1.5">
          <button
            type="button"
            title="Cycle item color"
            onClick={() => {
              const nextTok =
                COLOR_TOKENS[(COLOR_TOKENS.indexOf(item.color) + 1) % COLOR_TOKENS.length];
              const next = items.map((it, i) => (i === idx ? { ...it, color: nextTok } : it));
              update({ stripItems: next });
            }}
            className="w-4 h-6 rounded-[3px] shrink-0"
            style={{ backgroundColor: resolveColor(theme, item.color) }}
          />
          <input
            type="text"
            value={item.label}
            aria-label="Strip item label"
            onChange={(e) => {
              const next = items.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it));
              update({ stripItems: next }, false);
            }}
            className="w-16 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs"
          />
          <input
            type="text"
            value={item.value}
            aria-label="Strip item value"
            onChange={(e) => {
              const next = items.map((it, i) => (i === idx ? { ...it, value: e.target.value } : it));
              update({ stripItems: next }, false);
            }}
            className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs font-code"
          />
          <select
            value={item.status}
            aria-label="Strip item status"
            onChange={(e) => {
              const next = items.map((it, i) =>
                i === idx
                  ? { ...it, status: e.target.value as 'nominal' | 'caution' | 'alert' }
                  : it,
              );
              update({ stripItems: next });
            }}
            className="bg-[#0A0C10] border border-[#252A36] rounded px-1 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
          >
            <option value="nominal">nominal</option>
            <option value="caution">caution</option>
            <option value="alert">alert</option>
          </select>
          <button
            type="button"
            title={item.binding ? 'Edit data binding' : 'Bind to live data'}
            onClick={() => setExpandedId(expandedId === item.id ? null : item.id)}
            className={`p-1 shrink-0 ${
              item.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
            }`}
          >
            <Link2 className="w-3 h-3" />
          </button>
          {items.length > 1 && (
            <button
              type="button"
              onClick={() => update({ stripItems: items.filter((_, i) => i !== idx) })}
              className="p-1 text-neutral-500 hover:text-red-400"
            >
              <Trash2 className="w-3 h-3" />
            </button>
          )}
          </div>
          {expandedId === item.id && (
            <BindingSection
              binding={item.binding}
              onChange={(next) => {
                const nextItems = items.map((it, i) =>
                  i === idx ? { ...it, binding: next } : it,
                );
                update({ stripItems: nextItems });
              }}
            />
          )}
        </div>
      ))}
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show clock</span>
        <input
          type="checkbox"
          checked={Boolean(w.showClock)}
          onChange={(e) => update({ showClock: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        The strip shows the worst active alarm only — it never becomes an
        alarm list.
      </p>
    </div>
  );
};

/**
 * Line / Area Chart section (Phase 7, §3.5). Time range + area/min-max
 * toggles, and the series list (label, colour chip, per-series live
 * binding). Demo histories are the catalog defaults — a series with no
 * stored values plots the generated demo curve, so there is no
 * per-point editor; the binding is what makes a series live.
 */
const LineChartSection: React.FC<{
  w: LcarsWidget;
  theme: LcarsThemePalette;
  update: (patch: Partial<LcarsWidget>, recordHistory?: boolean) => void;
}> = ({ w, theme, update }) => {
  const series = w.chartSeries ?? [];
  const [expandedId, setExpandedId] = useState<string | null>(null);
  return (
    <div className="space-y-2 pt-2 border-t border-[#222632]">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-medium text-neutral-400">
          Chart Series (max {LINE_CHART_MAX_SERIES})
        </span>
        <button
          type="button"
          disabled={series.length >= LINE_CHART_MAX_SERIES}
          onClick={() => {
            update({
              chartSeries: [
                ...series,
                {
                  id: `lc-${Date.now()}`,
                  label: `S${series.length + 1}`,
                  color: COLOR_TOKENS[series.length % COLOR_TOKENS.length],
                },
              ],
            });
          }}
          className="text-[11px] text-[#FF9900] hover:underline inline-flex items-center gap-0.5 disabled:opacity-40"
        >
          <Plus className="w-3 h-3" /> Add Series
        </button>
      </div>
      {series.map((s, idx) => (
        <div key={s.id} className="space-y-1.5">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              title="Cycle series color"
              onClick={() => {
                const nextTok =
                  COLOR_TOKENS[(COLOR_TOKENS.indexOf(s.color) + 1) % COLOR_TOKENS.length];
                const next = series.map((it, i) => (i === idx ? { ...it, color: nextTok } : it));
                update({ chartSeries: next });
              }}
              className="w-4 h-6 rounded-[3px] shrink-0"
              style={{ backgroundColor: resolveColor(theme, s.color) }}
            />
            <input
              type="text"
              value={s.label}
              aria-label="Series label"
              onChange={(e) => {
                const next = series.map((it, i) => (i === idx ? { ...it, label: e.target.value } : it));
                update({ chartSeries: next }, false);
              }}
              className="flex-1 min-w-0 bg-[#0A0C10] border border-[#252A36] rounded px-1.5 py-1 text-xs"
            />
            <button
              type="button"
              title={s.binding ? 'Edit data binding' : 'Bind to live data'}
              onClick={() => setExpandedId(expandedId === s.id ? null : s.id)}
              className={`p-1 shrink-0 ${
                s.binding ? 'text-[#FF9900]' : 'text-neutral-500 hover:text-neutral-200'
              }`}
            >
              <Link2 className="w-3 h-3" />
            </button>
            {series.length > 1 && (
              <button
                type="button"
                onClick={() => update({ chartSeries: series.filter((_, i) => i !== idx) })}
                className="p-1 text-neutral-500 hover:text-red-400"
              >
                <Trash2 className="w-3 h-3" />
              </button>
            )}
          </div>
          {expandedId === s.id && (
            <BindingSection
              binding={s.binding}
              onChange={(next) => {
                const nextSeries = series.map((it, i) =>
                  i === idx ? { ...it, binding: next } : it,
                );
                update({ chartSeries: nextSeries });
              }}
            />
          )}
        </div>
      ))}
      <div>
        <label className="block text-[11px] text-neutral-500 mb-1">Time range</label>
        <select
          value={w.chartTimeRange ?? '24h'}
          onChange={(e) => update({ chartTimeRange: e.target.value as LineChartTimeRange })}
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        >
          {(Object.keys(LINE_CHART_TIME_RANGES) as LineChartTimeRange[]).map((r) => (
            <option key={r} value={r}>
              {LINE_CHART_TIME_RANGES[r].label} — last{' '}
              {r === '1h' ? 'hour' : r === '6h' ? '6 hours' : r === '24h' ? '24 hours' : '7 days'}
            </option>
          ))}
        </select>
      </div>
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Fill area under the line</span>
        <input
          type="checkbox"
          checked={w.chartShowArea !== false}
          onChange={(e) => update({ chartShowArea: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <label className="flex items-center justify-between text-xs text-neutral-300 cursor-pointer">
        <span>Show min / max labels</span>
        <input
          type="checkbox"
          checked={w.chartShowMinMax !== false}
          onChange={(e) => update({ chartShowMinMax: e.target.checked })}
          className="accent-[#FF9900]"
        />
      </label>
      <p className="text-[11px] text-neutral-500 leading-relaxed">
        Unbound series plot their demo history. A bound series appends its
        live value as the newest point in Live Preview — stale data shows
        — and dims the line instead of freezing it.
      </p>
    </div>
  );
};

const BINDING_SOURCE_OPTIONS: { value: BindingSource | ''; label: string }[] = [
  { value: '', label: 'None — static value' },
  { value: 'demo', label: 'Demo data' },
  { value: 'opensolarpi', label: 'OpenSolarPi (live)' },
  { value: 'home-assistant', label: 'Home Assistant (live)' },
];

/**
 * Data binding editor (§5.1, Phase 6). One structured binding per
 * widget / node / row: source, path (autocomplete from the known-path
 * catalog for that source), format, unit, decimals, thresholds.
 * Picking a known path adopts its format/unit/decimals/scale — the
 * OpenSolarPi power paths render watts as kW (scale 0.001). Thresholds
 * are in the displayed unit. A Home Assistant path is an entity id;
 * the widget-level caller also mirrors it into `entityId`.
 */
const BindingSection: React.FC<{
  binding: WidgetBinding | undefined;
  onChange: (binding: WidgetBinding | undefined) => void;
}> = ({ binding, onChange }) => {
  const listId = useId();
  const source = binding?.source ?? '';
  const paths = source ? knownPathsForSource(source) : [];
  const known = binding ? knownPathForBinding(binding) : undefined;
  const isKnownPath = Boolean(binding && known);
  const inputCls =
    'w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]';
  const numberInputCls =
    'w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 font-code focus:outline-none focus:border-[#FF9900]';

  const setSource = (next: BindingSource | '') => {
    if (next === '') {
      onChange(undefined);
      return;
    }
    const first = knownPathsForSource(next)[0];
    // Home Assistant paths are entity ids the user must pick — don't
    // pre-fill a placeholder that would never resolve.
    onChange({
      source: next,
      path: next === 'home-assistant' ? '' : first?.path ?? '',
      format: first?.format ?? 'number',
      unit: first?.unit ?? '',
      decimals: first?.decimals ?? (first?.format === 'percent' ? 0 : 1),
      scale: first?.scale,
    });
  };

  const setPath = (path: string) => {
    if (!binding) return;
    const match = knownPathsForSource(binding.source).find((p) => p.path === path);
    onChange({
      ...binding,
      path,
      ...(match
        ? {
            format: match.format,
            unit: match.unit ?? '',
            decimals: match.decimals ?? (match.format === 'percent' ? 0 : 1),
            scale: match.scale,
          }
        : {}),
    });
  };

  return (
    <div className="space-y-2 pt-2 border-t border-[#222632]">
      <div className="flex items-center gap-1.5">
        <Link2 className="w-3.5 h-3.5 text-neutral-400 shrink-0" />
        <span className="text-[11px] font-medium text-neutral-400">Data Binding</span>
      </div>
      <div>
        <label className="block text-[11px] text-neutral-500 mb-1">Source</label>
        <select
          value={source}
          onChange={(e) => setSource(e.target.value as BindingSource | '')}
          className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
        >
          {BINDING_SOURCE_OPTIONS.map((opt) => (
            <option key={opt.value || 'none'} value={opt.value}>
              {opt.label}
            </option>
          ))}
        </select>
      </div>
      {binding && (
        <>
          <div>
            <label className="block text-[11px] text-neutral-500 mb-1">
              {source === 'home-assistant' ? 'Entity ID' : 'Field path'}
            </label>
            <input
              type="text"
              list={listId}
              value={binding.path}
              placeholder={
                source === 'home-assistant'
                  ? 'sensor.battery_soc'
                  : 'totals.pv_power_w'
              }
              onChange={(e) => setPath(e.target.value)}
              className={`${inputCls} font-code`}
            />
            <datalist id={listId}>
              {paths.map((p) => (
                <option key={p.path} value={p.path}>
                  {p.label}
                </option>
              ))}
            </datalist>
            {binding.path && !isKnownPath && (
              <p className="text-[11px] text-amber-400/90 mt-1 leading-relaxed">
                Unknown path for this source — check the field name. The
                preview shows — until it resolves.
              </p>
            )}
            {known?.label && (
              <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                {known.label}
                {known.unit ? ` · ${known.unit}` : ''}
              </p>
            )}
          </div>
          <div className="grid grid-cols-3 gap-1.5">
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Format</label>
              <select
                value={binding.format ?? known?.format ?? 'number'}
                onChange={(e) =>
                  onChange({
                    ...binding,
                    format: e.target.value as WidgetBinding['format'],
                  })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-1.5 py-1 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                <option value="number">number</option>
                <option value="percent">percent</option>
                <option value="word">word</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Unit</label>
              <input
                type="text"
                value={binding.unit ?? ''}
                placeholder={known?.unit ?? ''}
                onChange={(e) => onChange({ ...binding, unit: e.target.value })}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">Decimals</label>
              <input
                type="number"
                min={0}
                max={6}
                value={binding.decimals ?? known?.decimals ?? 1}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) {
                    onChange({ ...binding, decimals: Math.max(0, Math.min(6, Math.round(v))) });
                  }
                }}
                className={numberInputCls}
              />
            </div>
          </div>
          {(binding.format ?? known?.format ?? 'number') !== 'word' && (
            <div className="grid grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">
                  Warn at ≥
                </label>
                <input
                  type="number"
                  value={binding.thresholds?.warn ?? ''}
                  placeholder="—"
                  onChange={(e) => {
                    const v = e.target.value === '' ? undefined : Number(e.target.value);
                    onChange({
                      ...binding,
                      thresholds: { ...binding.thresholds, warn: v },
                    });
                  }}
                  className={numberInputCls}
                />
              </div>
              <div>
                <label className="block text-[11px] text-neutral-500 mb-1">
                  Alert at ≥
                </label>
                <input
                  type="number"
                  value={binding.thresholds?.alert ?? ''}
                  placeholder="—"
                  onChange={(e) => {
                    const v = e.target.value === '' ? undefined : Number(e.target.value);
                    onChange({
                      ...binding,
                      thresholds: { ...binding.thresholds, alert: v },
                    });
                  }}
                  className={numberInputCls}
                />
              </div>
            </div>
          )}
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            Thresholds are in the displayed unit and recolour the value
            (warn → highlight, alert → red). Unbound widgets keep their
            static value; a bound widget with no live connection shows its
            demo value with a DEMO marker in the editor and — in preview.
          </p>
        </>
      )}
    </div>
  );
};

export const InspectorSidebar: React.FC<InspectorSidebarProps> = ({
  config,
  theme,
  selectedWidget,
  selectedWidgets,
  widgets,
  widgetCount,
  onUpdateConfig,
  onUpdateWidget,
  onUpdateWidgets,
  onDuplicateWidget,
  onDeleteWidgets,
  onAlignWidgets,
  onDistributeWidgets,
  onReorderWidget,
  onGroupWidgets,
  onUngroupWidget,
  pinned = true,
  onTogglePin,
}) => {
  const typeScale = getTypeScale(config);
  const typeSteps = getTypeSteps(typeScale);
  const contrastIssues = getThemeContrastIssues(theme);
  // Which status-list row has its data-binding editor expanded (§5.1).
  const [statusBindingRow, setStatusBindingRow] = useState<string | null>(null);

  if (!selectedWidget) {
    const presetId = detectCanvasPreset(config);
    const pixelSize = computeCanvasPixelSize(config);
    const fit = fitsViewport(config);
    return (
      <aside className="w-[288px] shrink-0 bg-[#111318] border-l border-[#222632] flex flex-col h-full overflow-hidden">
        <div className="p-3.5 border-b border-[#222632] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-neutral-200 tracking-wide">Canvas Settings</h2>
            <p className="text-[11px] text-neutral-500 mt-0.5 tabular-nums">
              {config.columns} columns · {widgetCount} widgets
            </p>
          </div>
          {onTogglePin && (
            <PanelPinButton pinned={pinned} label="Inspector" onToggle={onTogglePin} />
          )}
        </div>

        <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Layout Title
            </label>
            <input
              type="text"
              value={config.title}
              onChange={(e) => onUpdateConfig({ title: e.target.value })}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            />
          </div>

          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Canvas Preset
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {CANVAS_PRESETS.map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => onUpdateConfig(applyCanvasPreset(preset))}
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    presetId === preset.id
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {preset.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() =>
                  onUpdateConfig({ targetWidth: undefined, targetHeight: undefined })
                }
                className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                  presetId === CUSTOM_PRESET_ID
                    ? 'bg-[#232838] border-[#FF9900] text-white'
                    : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                }`}
              >
                Custom
              </button>
            </div>
            <p className="text-[11px] text-neutral-500 mt-1.5 tabular-nums">
              Canvas:{' '}
              {pixelSize.width != null ? `${pixelSize.width} × ` : 'fluid × '}
              {pixelSize.height} px
            </p>
            <p
              className={`text-[11px] mt-0.5 ${
                fit.fits ? 'text-emerald-400' : 'text-amber-400'
              }`}
            >
              {fit.fits
                ? 'Fits 1024×600'
                : `Exceeds 1024×600${fit.overflowX > 0 ? ` by ${fit.overflowX}px wide` : ''}${
                    fit.overflowY > 0 ? ` by ${fit.overflowY}px tall` : ''
                  }`}
            </p>
          </div>

          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Type Scale
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(
                [
                  { ratio: 1.25 as const, label: '1.25 · Major third' },
                  { ratio: 1.2 as const, label: '1.2 · Minor third (dense)' },
                ] as { ratio: TypeScale['ratio']; label: string }[]
              ).map((opt) => (
                <button
                  key={opt.ratio}
                  type="button"
                  onClick={() =>
                    onUpdateConfig({ typeScale: { base: typeScale.base, ratio: opt.ratio } })
                  }
                  className={`px-2 py-1.5 text-xs rounded-md border transition-colors ${
                    typeScale.ratio === opt.ratio
                      ? 'bg-[#232838] border-[#FF9900] text-white'
                      : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>
            <p className="text-[11px] text-neutral-500 mt-1.5 tabular-nums leading-relaxed">
              {TYPE_STEP_NAMES.map((step) => `${step} ${typeSteps[step]}`).join(' · ')} px
            </p>
          </div>

          {contrastIssues.length > 0 && (
            <div className="rounded-md border border-amber-500/40 bg-amber-500/10 px-2.5 py-2">
              <p className="text-[11px] text-amber-300 leading-relaxed">
                <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                {contrastIssues.length} theme colour
                {contrastIssues.length === 1 ? '' : 's'} fail WCAG AA contrast for
                text-on-block (see Export → Readability report).
              </p>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-2">
              LCARS Color Theme
            </label>
            <div className="space-y-1.5">
              {LCARS_THEME_LIST.map((t) => {
                const isSelected = t.id === config.themeId;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => onUpdateConfig({ themeId: t.id as LcarsThemeId })}
                    className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg border text-left transition-colors ${
                      isSelected
                        ? 'bg-[#191D28] border-[#FF9900]'
                        : 'bg-[#141720] border-[#232836] hover:border-[#373E52]'
                    }`}
                  >
                    <div>
                      <div className="text-xs font-medium text-neutral-100">{t.name}</div>
                      <div className="text-[10px] text-neutral-500">{t.era}</div>
                    </div>
                    <div className="flex items-center gap-1">
                      {(['primary', 'secondary', 'info', 'accent'] as LcarsColorToken[]).map((tok) => (
                        <span
                          key={tok}
                          className="w-3 h-3 rounded-[2px]"
                          style={{ backgroundColor: t.colors[tok] }}
                        />
                      ))}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Custom theme (§4.5): duplicate a built-in, edit its 8 tokens,
              import/export as JSON. Lives on the layout document. */}
          <CustomThemeEditor config={config} theme={theme} onUpdateConfig={onUpdateConfig} />

          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Grid Columns
              </label>
              <select
                value={config.columns}
                onChange={(e) => onUpdateConfig({ columns: Number(e.target.value) })}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                <option value={8}>8 Columns</option>
                <option value={12}>12 Columns</option>
                <option value={16}>16 Columns</option>
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Minimum Rows
              </label>
              <input
                type="number"
                min={6}
                max={20}
                value={config.rows}
                onChange={(e) =>
                  onUpdateConfig({ rows: Math.max(6, Math.min(20, Number(e.target.value) || 10)) })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Row Height (px)
              </label>
              <input
                type="number"
                min={32}
                max={96}
                step={2}
                value={config.rowHeight}
                onChange={(e) =>
                  onUpdateConfig({
                    rowHeight: Math.max(32, Math.min(96, Number(e.target.value) || 50)),
                  })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
                Gutter Gap (px)
              </label>
              <input
                type="number"
                min={2}
                max={18}
                value={config.gap}
                onChange={(e) =>
                  onUpdateConfig({ gap: Math.max(2, Math.min(18, Number(e.target.value) || 6)) })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          </div>

          <div className="pt-3 border-t border-[#222632]">
            <h3 className="text-[11px] font-medium text-neutral-400 mb-2">Shortcuts</h3>
            <dl className="space-y-1.5 text-[11px]">
              <div className="flex justify-between">
                <dt className="text-neutral-500">Nudge widget</dt>
                <dd className="font-code text-neutral-300">Arrow keys</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Duplicate</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + D</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Copy / Paste</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + C / V</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Select all</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + A</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Toggle in selection</dt>
                <dd className="font-code text-neutral-300">Shift + click</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Marquee-select</dt>
                <dd className="font-code text-neutral-300">Drag empty canvas</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Undo / Redo</dt>
                <dd className="font-code text-neutral-300">Ctrl / Cmd + Z</dd>
              </div>
              <div className="flex justify-between">
                <dt className="text-neutral-500">Delete selected</dt>
                <dd className="font-code text-neutral-300">Delete / Backspace</dd>
              </div>
            </dl>
          </div>
        </div>
      </aside>
    );
  }

  // Multi-selection panel (§4.3): align / distribute / lock / hide /
  // delete for the whole selection. The last-selected widget is the one
  // the single-widget Inspector below would show.
  if (selectedWidgets.length > 1) {
    const ids = selectedWidgets.map((w) => w.id);
    const allLocked = selectedWidgets.every((w) => w.locked);
    const allHidden = selectedWidgets.every((w) => w.hidden);
    return (
      <aside className="w-[288px] shrink-0 bg-[#111318] border-l border-[#222632] flex flex-col h-full overflow-hidden">
        <div className="p-3.5 border-b border-[#222632] flex items-start justify-between gap-2">
          <div className="min-w-0">
            <h2 className="text-xs font-semibold text-neutral-100">Multiple Selection</h2>
            <p className="text-[11px] text-neutral-500 mt-0.5">
              {selectedWidgets.length} widgets selected
            </p>
          </div>
          {onTogglePin && (
            <PanelPinButton pinned={pinned} label="Inspector" onToggle={onTogglePin} />
          )}
        </div>
        <div className="flex-1 overflow-y-auto p-3.5 space-y-5">
          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Align
            </span>
            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { mode: 'left' as AlignMode, label: 'Left', Icon: AlignStartVertical },
                  { mode: 'center-x' as AlignMode, label: 'Centre', Icon: AlignCenterVertical },
                  { mode: 'right' as AlignMode, label: 'Right', Icon: AlignEndVertical },
                  { mode: 'top' as AlignMode, label: 'Top', Icon: AlignStartHorizontal },
                  { mode: 'middle' as AlignMode, label: 'Middle', Icon: AlignCenterHorizontal },
                  { mode: 'bottom' as AlignMode, label: 'Bottom', Icon: AlignEndHorizontal },
                ] as const
              ).map(({ mode, label, Icon }) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => onAlignWidgets(mode)}
                  title={`Align ${label.toLowerCase()}`}
                  className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] inline-flex items-center justify-center gap-1 transition-colors"
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              Distribute (equal spacing)
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => onDistributeWidgets('horizontal')}
                disabled={selectedWidgets.length < 3}
                title="Space evenly left to right"
                className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1 transition-colors"
              >
                <AlignHorizontalDistributeCenter className="w-3.5 h-3.5" />
                Horizontal
              </button>
              <button
                type="button"
                onClick={() => onDistributeWidgets('vertical')}
                disabled={selectedWidgets.length < 3}
                title="Space evenly top to bottom"
                className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white hover:border-[#3A4256] disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1 transition-colors"
              >
                <AlignVerticalDistributeCenter className="w-3.5 h-3.5" />
                Vertical
              </button>
            </div>
            {selectedWidgets.length < 3 && (
              <p className="text-[11px] text-neutral-500 mt-1.5">
                Distribute needs at least 3 selected widgets.
              </p>
            )}
          </div>
          <div className="pt-2 border-t border-[#222632] space-y-2">
            {/* Group (mini-plan Phase 3): the selection becomes one
                group that moves together. Disabled with the reason
                when the selection can't group (a group, or a widget
                already in one) — no error path to hit. */}
            {(() => {
              const check = canGroupSelection(widgets, ids);
              return (
                <>
                  <button
                    type="button"
                    onClick={() => onGroupWidgets(ids)}
                    disabled={!check.ok}
                    title={check.ok ? 'Group the selection (Ctrl+G)' : check.reason}
                    className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white disabled:opacity-35 disabled:pointer-events-none inline-flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Group className="w-3.5 h-3.5" />
                    Group {selectedWidgets.length} widgets
                  </button>
                  {!check.ok && (
                    <p className="text-[11px] text-neutral-500 leading-relaxed">
                      {check.reason}
                    </p>
                  )}
                </>
              );
            })()}
            <button
              type="button"
              onClick={() => onUpdateWidgets(ids, { locked: !allLocked })}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {allLocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
              {allLocked ? 'Unlock all' : 'Lock all'}
            </button>
            <button
              type="button"
              onClick={() => onUpdateWidgets(ids, { hidden: !allHidden })}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              {allHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
              {allHidden ? 'Show all' : 'Hide all'}
            </button>
            <button
              type="button"
              onClick={() => onDeleteWidgets(ids)}
              className="w-full px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-red-400 inline-flex items-center justify-center gap-1.5 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              Delete {selectedWidgets.length} widgets
            </button>
          </div>
          <p className="text-[11px] text-neutral-500 leading-relaxed">
            Click one widget to inspect it alone. Shift-click toggles widgets
            in the selection; drag on empty canvas to marquee-select.
          </p>
        </div>
      </aside>
    );
  }

  const w = selectedWidget;
  const update = (patch: Partial<LcarsWidget>, recordHistory = true) =>
    onUpdateWidget(w.id, patch, recordHistory);

  const supportsSound =
    w.type === 'button' ||
    w.type === 'flatside-button' ||
    w.type === 'button-group' ||
    w.type === 'toggle' ||
    w.type === 'keypad' ||
    w.type === 'accordion';

  const supportsSecondaryColor =
    w.type === 'elbow' ||
    w.type === 'bar' ||
    w.type === 'text-bar' ||
    w.type === 'bar-panel' ||
    w.type === 'button' ||
    w.type === 'flatside-button' ||
    w.type === 'keypad' ||
    w.type === 'accordion' ||
    w.type === 'slider' ||
    w.type === 'toggle' ||
    w.type === 'readout' ||
    w.type === 'gauge' ||
    w.type === 'hero-readout' ||
    w.type === 'cascade' ||
    w.type === 'schematic' ||
    w.type === 'image-frame' ||
    w.type === 'emblem' ||
    w.type === 'clock' ||
    w.type === 'heading' ||
    w.type === 'blockquote';

  return (
    <aside className="w-[288px] shrink-0 bg-[#111318] border-l border-[#222632] flex flex-col h-full overflow-hidden">
      <div className="p-3.5 border-b border-[#222632] flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-xs font-semibold text-neutral-100 truncate">Inspector</h2>
          <p className="text-[11px] text-neutral-500 truncate capitalize">
            {w.type.replace(/-/g, ' ')} · C{w.col}:R{w.row}
          </p>
        </div>
        <div className="flex items-center gap-1 shrink-0">
          {onTogglePin && (
            <PanelPinButton pinned={pinned} label="Inspector" onToggle={onTogglePin} />
          )}
          <button
            type="button"
            title="Duplicate widget"
            onClick={() => onDuplicateWidget(w.id)}
            className="p-1.5 rounded-md text-neutral-400 hover:text-white hover:bg-[#1E222E] transition-colors"
          >
            <Copy className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            title="Delete widget"
            onClick={() => onDeleteWidgets([w.id])}
            className="p-1.5 rounded-md text-neutral-400 hover:text-red-400 hover:bg-[#1E222E] transition-colors"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto p-3.5 space-y-4">
        {/* Position & Span */}
        <div>
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Grid Geometry
          </span>
          <div className="grid grid-cols-4 gap-1.5">
            {[
              { key: 'col', label: 'Col', val: w.col, min: 1, max: config.columns },
              { key: 'row', label: 'Row', val: w.row, min: 1, max: 20 },
              { key: 'colSpan', label: 'W', val: w.colSpan, min: 1, max: config.columns },
              { key: 'rowSpan', label: 'H', val: w.rowSpan, min: 1, max: 14 },
            ].map((field) => (
              <label key={field.key} className="block">
                <span className="block text-[10px] text-neutral-500 mb-0.5">{field.label}</span>
                <input
                  type="number"
                  min={field.min}
                  max={field.max}
                  value={field.val}
                  onChange={(e) => {
                    const num = Math.max(
                      field.min,
                      Math.min(field.max, Number(e.target.value) || field.min)
                    );
                    update({ [field.key]: num });
                  }}
                  className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
                />
              </label>
            ))}
          </div>

          {/* Sub-grid note — informational, not an error: a widget sits
              off the main grid when it was placed or sized in eighth
              steps, e.g. to sit flush along an elbow sweep. One tap
              snaps it back to whole cells. */}
          {isOffMainGrid(w) && (
            <div
              className="mt-2 rounded-md border px-2.5 py-2"
              style={{
                borderColor: theme.colors.ice,
                backgroundColor: 'rgba(153, 204, 255, 0.06)',
              }}
            >
              <p className="text-[11px] leading-relaxed" style={{ color: theme.colors.ice }}>
                Sub-grid: {describeSubGridOffset(w)} — off the main grid by
                design, so it can sit flush to an elbow sweep.
              </p>
              <button
                type="button"
                onClick={() =>
                  update({ colOff: 0, rowOff: 0, colSpanOff: 0, rowSpanOff: 0 })
                }
                className="mt-1.5 text-[11px] font-semibold underline underline-offset-2 hover:opacity-80"
                style={{ color: theme.colors.ice }}
              >
                Snap to main grid
              </button>
            </div>
          )}
        </div>

        {/* Common Labels */}
        <div className="space-y-2.5">
          <div>
            <label className="block text-[11px] font-medium text-neutral-400 mb-1">Label</label>
            <input
              type="text"
              value={w.label}
              onChange={(e) => update({ label: e.target.value }, false)}
              className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
            />
          </div>

          {(w.type === 'elbow' ||
            w.type === 'bar' ||
            w.type === 'button' ||
            w.type === 'flatside-button') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                LCARS Code
              </label>
              <input
                type="text"
                value={w.code ?? ''}
                onChange={(e) => update({ code: e.target.value }, false)}
                placeholder="47-01"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {(w.type === 'button' ||
            w.type === 'flatside-button' ||
            w.type === 'keypad' ||
            w.type === 'slider' ||
            w.type === 'toggle' ||
            w.type === 'readout' ||
            w.type === 'hero-readout' ||
            w.type === 'power-node' ||
            w.type === 'gauge') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Entity ID (YAML Export)
              </label>
              <input
                type="text"
                value={w.entityId ?? ''}
                onChange={(e) => update({ entityId: e.target.value }, false)}
                placeholder="sensor.warp_core"
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {/* Data binding (§5.1, Phase 6) — value widgets only. A Home
              Assistant binding mirrors its entity id into `entityId` so
              the YAML exporter keeps working. */}
          {(w.type === 'readout' ||
            w.type === 'gauge' ||
            w.type === 'hero-readout' ||
            w.type === 'power-node' ||
            w.type === 'slider') && (
            <BindingSection
              binding={w.binding}
              onChange={(next) => {
                if (next?.source === 'home-assistant') {
                  update({ binding: next, entityId: next.path });
                } else {
                  update({ binding: next });
                }
              }}
            />
          )}

          {(w.type === 'readout' || w.type === 'hero-readout' || w.type === 'power-node' || w.type === 'schematic' || w.type === 'emblem') && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Sublabel{w.type === 'hero-readout' ? ' (direction word)' : ''}
              </label>
              <input
                type="text"
                value={w.sublabel ?? ''}
                onChange={(e) => update({ sublabel: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {w.type === 'heading' && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Subtitle Text
              </label>
              <input
                type="text"
                value={w.bodyText ?? ''}
                onChange={(e) => update({ bodyText: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}

          {w.type === 'blockquote' && (
            <div>
              <label className="block text-[11px] font-medium text-neutral-400 mb-1">
                Callout Body Text
              </label>
              <textarea
                rows={3}
                value={w.bodyText ?? ''}
                onChange={(e) => update({ bodyText: e.target.value }, false)}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900] resize-none"
              />
            </div>
          )}

          {(w.type === 'image-frame' || w.type === 'emblem') && (
            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-[11px] font-medium text-neutral-400">Image Asset URL</label>
                <button
                  type="button"
                  onClick={() => update({ imageUrl: STARFLEET_EMBLEM_URL })}
                  className="text-[10px] text-[#FF9900] hover:underline"
                >
                  Starfleet Emblem
                </button>
              </div>
              <input
                type="text"
                value={w.imageUrl ?? STARFLEET_EMBLEM_URL}
                onChange={(e) => update({ imageUrl: e.target.value }, false)}
                placeholder={STARFLEET_EMBLEM_URL}
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs font-code text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              />
            </div>
          )}
        </div>

        {/* Typography */}
        <TypographySection
          widget={w}
          config={config}
          theme={theme}
          update={update}
        />

        {/* Visibility & Order (§4.3) */}
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Visibility &amp; Order
          </span>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => update({ locked: !w.locked })}
              title={
                w.locked
                  ? 'Locked — unlock to move, resize or edit'
                  : 'Lock — cannot move, resize or edit until unlocked'
              }
              className={`px-2 py-1.5 text-xs rounded-md border transition-colors inline-flex items-center justify-center gap-1.5 ${
                w.locked
                  ? 'bg-[#232838] border-[#FF9900] text-white'
                  : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {w.locked ? <Lock className="w-3.5 h-3.5" /> : <Unlock className="w-3.5 h-3.5" />}
              {w.locked ? 'Locked' : 'Lock'}
            </button>
            <button
              type="button"
              onClick={() => update({ hidden: !w.hidden })}
              title={
                w.hidden
                  ? 'Hidden — excluded from preview and exports, kept in the document'
                  : 'Hide — excluded from preview and exports, kept in the document'
              }
              className={`px-2 py-1.5 text-xs rounded-md border transition-colors inline-flex items-center justify-center gap-1.5 ${
                w.hidden
                  ? 'bg-[#232838] border-[#FF9900] text-white'
                  : 'bg-[#0A0C10] border-[#252A36] text-neutral-400 hover:text-neutral-200'
              }`}
            >
              {w.hidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              {w.hidden ? 'Hidden' : 'Hide'}
            </button>
          </div>
          <div className="grid grid-cols-2 gap-1.5 mt-1.5">
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'forward')}
              title="Bring one step forward (overlaps widgets above)"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <ChevronsUp className="w-3.5 h-3.5" />
              Forward
            </button>
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'backward')}
              title="Send one step backward"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <ChevronsDown className="w-3.5 h-3.5" />
              Backward
            </button>
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'front')}
              title="Bring to front"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Copy className="w-3.5 h-3.5 rotate-180" />
              To Front
            </button>
            <button
              type="button"
              onClick={() => onReorderWidget(w.id, 'back')}
              title="Send to back"
              className="px-2 py-1.5 text-xs rounded-md border border-[#252A36] bg-[#0A0C10] text-neutral-300 hover:text-white inline-flex items-center justify-center gap-1 transition-colors"
            >
              <Copy className="w-3.5 h-3.5" />
              To Back
            </button>
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
            Z-order is the widget order in the document — front widgets paint
            over the ones behind them.
          </p>
        </div>

        {/* Advanced (§4.3) — escape hatches, not the normal way to lay out */}
        <div className="pt-2 border-t border-[#222632]">
          <span className="block text-[11px] font-medium text-neutral-400 mb-1.5">
            Advanced
          </span>
          <div className="grid grid-cols-2 gap-2.5">
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">
                Padding (px)
              </label>
              <input
                type="number"
                min={0}
                max={64}
                value={w.padding ?? 0}
                onChange={(e) =>
                  update({ padding: Math.max(0, Math.min(64, Number(e.target.value) || 0)) })
                }
                className="w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 tabular-nums focus:outline-none focus:border-[#FF9900]"
              />
            </div>
            <div>
              <label className="block text-[11px] text-neutral-500 mb-1">
                Opacity ({Math.round((w.opacity ?? 1) * 100)}%)
              </label>
              <input
                type="range"
                min={0.05}
                max={1}
                step={0.05}
                value={w.opacity ?? 1}
                onChange={(e) => update({ opacity: Number(e.target.value) })}
                aria-label="Widget opacity"
                className="w-full accent-[#FF9900]"
              />
            </div>
          </div>
          <p className="text-[11px] text-neutral-500 mt-1.5 leading-relaxed">
            Inner inset and transparency for decorative widgets. Use the grid
            for layout — these are escape hatches.
          </p>
        </div>

        {/* Theme Color Pickers */}
        <ColorPickerRow
          label="Primary Color"
          value={w.color}
          theme={theme}
          onChange={(token) => update({ color: token })}
        />

        {supportsSecondaryColor && (
          <ColorPickerRow
            label="Secondary / Active Color"
            value={w.secondaryColor ?? 'accent'}
            theme={theme}
            onChange={(token) => update({ secondaryColor: token })}
          />
        )}

        {/* LCARS Sound Preset */}
        {supportsSound && (
          <div className="pt-2 border-t border-[#222632]">
            <label className="block text-[11px] font-medium text-neutral-400 mb-1.5">
              LCARS Audio Effect
            </label>
            <div className="flex items-center gap-1.5">
              <select
                value={w.sound ?? theme.defaultSound}
                onChange={(e) => {
                  const preset = e.target.value as SoundPreset;
                  update({ sound: preset });
                  playLcarsTone(preset, true);
                }}
                className="flex-1 bg-[#0A0C10] border border-[#252A36] rounded-md px-2 py-1.5 text-xs text-neutral-100 focus:outline-none focus:border-[#FF9900]"
              >
                {SOUND_PRESETS.map((s) => (
                  <option key={s.value} value={s.value}>
                    {s.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                title="Preview LCARS sound"
                onClick={() => playLcarsTone(w.sound ?? theme.defaultSound, true)}
                className="p-1.5 rounded-md bg-[#161923] border border-[#252A36] text-neutral-300 hover:text-white hover:border-[#3A4256]"
              >
                <Volume2 className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Elbow-specific */}
        {w.type === 'elbow' && (
          <ElbowSection w={w} update={update} />
        )}

        {/* Power-flow diagram */}
        {w.type === 'power-flow' && (
          <PowerFlowSection w={w} update={update} />
        )}

        {/* Generic power node */}
        {w.type === 'power-node' && (
          <PowerNodeSection w={w} update={update} />
        )}

        {/* D-pad */}
        {w.type === 'dpad' && (
          <DpadSection w={w} theme={theme} update={update} />
        )}

        {/* Alert symbol */}
        {w.type === 'alert-symbol' && (
          <AlertSymbolSection w={w} update={update} />
        )}

        {/* Flow line */}
        {w.type === 'flow-line' && (
          <FlowLineSection w={w} widgets={widgets} theme={theme} update={update} />
        )}

        {/* Group wrapper */}
        {w.type === 'group' && (
          <GroupSection
            w={w}
            widgets={widgets}
            theme={theme}
            update={update}
            onUngroupWidget={onUngroupWidget}
          />
        )}

        {/* Status strip */}
        {w.type === 'status-strip' && (
          <StatusStripSection w={w} theme={theme} update={update} />
        )}

        {/* Line / Area Chart */}
        {w.type === 'line-chart' && (
          <LineChartSection w={w} theme={theme} update={update} />
        )}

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
      </div>
    </aside>
  );
};
