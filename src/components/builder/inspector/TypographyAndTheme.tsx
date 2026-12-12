import React, { useEffect, useId, useRef, useState } from "react";
import { AlertTriangle, Download, Link2, Trash2, Upload } from "lucide-react";
import {
  CUSTOM_THEME_TOKENS,
  createCustomTheme,
  downloadCustomThemeJson,
  isValidHexColor,
  parseCustomThemeJson,
} from "../../../data/themes";
import type {
  BindingSource,
  CanvasConfig,
  LcarsColorToken,
  LcarsThemePalette,
  LcarsWidget,
  WidgetBinding,
} from "../../../types/lcars";
import {
  knownPathForBinding,
  knownPathsForSource,
} from "../../../utils/bindings";
import {
  TYPE_STEP_NAMES,
  WIDGET_TYPOGRAPHY_ROLES,
  ZONE_FILL_TYPES,
  getThemeContrastIssues,
  getTypeScale,
  getTypeSteps,
  getWidgetReadabilityIssues,
  resolveTypography,
  zoneFillFontSize,
  type TypeStepName,
  type TypographyRole,
} from "../../../utils/typography";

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

export const TypographySection: React.FC<{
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
export const CustomThemeEditor: React.FC<{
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
  const lastCustomIdRef = useRef<string | undefined>(custom?.id);
  useEffect(() => {
    if (lastCustomIdRef.current === custom?.id) return;
    lastCustomIdRef.current = custom?.id;
    setNameDraft(custom?.name ?? '');
    setTokenDrafts(custom ? { ...custom.colors } : ({} as Record<LcarsColorToken, string>));
  }, [custom]);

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
export const BindingSection: React.FC<{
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

