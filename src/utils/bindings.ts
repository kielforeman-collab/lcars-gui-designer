import type { WidgetBinding } from '../types/lcars';

/**
 * Data binding resolution (Phase 6, §5.1).
 *
 * Pure functions: given a structured `WidgetBinding` and a data snapshot
 * (a plain object — the OpenSolarPi `SiteSnapshot` JSON, a Home Assistant
 * entity-state map, or the built-in demo snapshot), read the value at the
 * binding path, format it, and derive a threshold status.
 *
 * Nothing here touches the network or React. The live sources live in
 * `dataSources.ts`; this module only answers "what does this binding show
 * for this snapshot?".
 *
 * Stale rule (§5.1): a bound widget with no live connection shows its
 * demo value with a "demo" marker in the editor, and `—` (not a frozen
 * number) in Live Preview when the data is stale. `STALE_AFTER_MS` is
 * the age at which a snapshot counts as stale (the OpenSolarPi poller
 * refreshes every 1–2 s, so 5 s means at least two missed polls).
 */

export type DataSourceMode = 'demo' | 'opensolarpi' | 'home-assistant';

export type LiveDataStatus = 'demo' | 'live' | 'stale' | 'error' | 'idle';

export type LiveDataErrorKind =
  | 'mixed-content'
  | 'network'
  | 'http'
  | 'auth'
  | 'timeout';

export interface LiveDataError {
  kind: LiveDataErrorKind;
  message: string;
}

/** The live-data state handed to the renderer. `snapshot` is the raw
 *  source document (OpenSolarPi `SiteSnapshot`, HA entity map, or the
 *  demo snapshot); `fetchedAt` is the epoch ms of the last good fetch. */
export interface LiveData {
  mode: DataSourceMode;
  snapshot: Record<string, unknown> | null;
  fetchedAt: number | null;
  status: LiveDataStatus;
  error?: LiveDataError;
}

export const STALE_AFTER_MS = 5000;

/** A snapshot is stale when it has never arrived, or its last good
 *  fetch is older than STALE_AFTER_MS. Demo snapshots are never stale. */
export function isSnapshotStale(live: LiveData, now: number = Date.now()): boolean {
  if (live.mode === 'demo') return false;
  if (live.fetchedAt == null) return true;
  return now - live.fetchedAt > STALE_AFTER_MS;
}

/**
 * Read a value out of a nested snapshot by dot-path, with `[n]` array
 * indexes (`inverters[0].pv_total_power_w`, `mppts[2].power_w`).
 * Returns `undefined` when any segment is missing.
 */
export function getPathValue(
  data: Record<string, unknown> | null | undefined,
  path: string,
): unknown {
  if (!data || !path) return undefined;
  let current: unknown = data;
  for (const rawSegment of path.split('.')) {
    if (current == null || typeof current !== 'object') return undefined;
    // Split `inverters[0]` into `inverters` + index 0.
    const match = /^([A-Za-z0-9_-]+)(?:\[(\d+)\])?$/.exec(rawSegment);
    if (!match) return undefined;
    const [, key, index] = match;
    current = (current as Record<string, unknown>)[key];
    if (index !== undefined) {
      if (!Array.isArray(current)) return undefined;
      current = current[Number(index)];
    }
  }
  return current;
}

export interface KnownPath {
  path: string;
  label: string;
  unit?: string;
  format: 'number' | 'percent' | 'word';
  decimals?: number;
  /**
   * Multiply the raw value by this before display. The OpenSolarPi API
   * reports power in watts, but the dashboard convention is kW, so the
   * power paths carry scale 0.001 and unit 'kW'. Thresholds apply to
   * the scaled (displayed) value. Percent/word paths never scale.
   */
  scale?: number;
}

/**
 * Known OpenSolarPi paths (§9 decision 4 — answered with the real API
 * field names). `/api/v1/metrics` returns the `SiteSnapshot` JSON from
 * `edge/crates/opensolar-core/src/telemetry.rs` (`totals`, `inverters[]`,
 * `battery_bank`, `system`, `site_name`); these paths read straight out
 * of that document. Verified against the local OpenSolarPi copy
 * (commit 484e0b6); the field names are the canonical telemetry shape.
 */
export const OPENSOLARPI_KNOWN_PATHS: KnownPath[] = [
  { path: 'totals.pv_power_w', label: 'PV power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'totals.load_power_w', label: 'Home load', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'totals.battery_power_w', label: 'Battery power (+ charging)', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'totals.battery_soc_pct', label: 'Battery SoC', unit: '%', format: 'percent', decimals: 0 },
  { path: 'totals.battery_voltage_v', label: 'Battery voltage', unit: 'V', format: 'number', decimals: 1 },
  { path: 'totals.battery_current_a', label: 'Battery current', unit: 'A', format: 'number', decimals: 1 },
  { path: 'totals.battery_temp_c', label: 'Battery temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'totals.generator_power_w', label: 'Generator power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'totals.grid_power_w', label: 'Grid power (+ import)', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'totals.smart_load_power_w', label: 'Smart load power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'totals.pv_energy_today_kwh', label: 'PV energy today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.load_energy_today_kwh', label: 'Load energy today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.battery_charge_today_kwh', label: 'Battery charged today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.battery_discharge_today_kwh', label: 'Battery discharged today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.generator_energy_today_kwh', label: 'Generator energy today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.grid_import_today_kwh', label: 'Grid imported today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.grid_export_today_kwh', label: 'Grid exported today', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'totals.estimated_savings_today_usd', label: 'Estimated savings today', unit: '$', format: 'number', decimals: 2 },
  { path: 'inverters[0].pv_total_power_w', label: 'Inverter PV power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'inverters[0].load_power_w', label: 'Inverter load power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'inverters[0].grid_voltage_l1_v', label: 'Grid voltage L1', unit: 'V', format: 'number', decimals: 1 },
  { path: 'inverters[0].grid_frequency_hz', label: 'Grid frequency', unit: 'Hz', format: 'number', decimals: 1 },
  { path: 'inverters[0].load_voltage_l1_v', label: 'Load voltage L1', unit: 'V', format: 'number', decimals: 1 },
  { path: 'inverters[0].battery_soc_pct', label: 'Inverter battery SoC', unit: '%', format: 'percent', decimals: 0 },
  { path: 'inverters[0].inverter_temp_c', label: 'Inverter temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'inverters[0].device_mode', label: 'Inverter mode', format: 'word' },
  { path: 'inverters[0].online', label: 'Inverter online', format: 'word' },
  { path: 'inverters[0].mppts[0].power_w', label: 'MPPT string 1 power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'inverters[0].mppts[1].power_w', label: 'MPPT string 2 power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'inverters[0].mppts[2].power_w', label: 'MPPT string 3 power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'inverters[0].mppts[3].power_w', label: 'MPPT string 4 power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'battery_bank.soc_pct', label: 'Battery bank SoC', unit: '%', format: 'percent', decimals: 0 },
  { path: 'battery_bank.soh_pct', label: 'Battery bank health', unit: '%', format: 'percent', decimals: 0 },
  { path: 'battery_bank.remaining_kwh', label: 'Battery remaining', unit: 'kWh', format: 'number', decimals: 1 },
  { path: 'battery_bank.voltage_v', label: 'Battery bank voltage', unit: 'V', format: 'number', decimals: 1 },
  { path: 'battery_bank.power_w', label: 'Battery bank power', unit: 'kW', format: 'number', decimals: 2, scale: 0.001 },
  { path: 'battery_bank.max_temp_c', label: 'Battery max temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'battery_bank.estimated_runtime_min', label: 'Battery runtime', unit: 'min', format: 'number', decimals: 0 },
  { path: 'system.cpu_temp_c', label: 'Pi CPU temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'system.uptime_seconds', label: 'Daemon uptime', unit: 's', format: 'number', decimals: 0 },
  { path: 'system.disk_used_pct', label: 'Disk used', unit: '%', format: 'percent', decimals: 0 },
  { path: 'site_name', label: 'Site name', format: 'word' },
  { path: 'active_tou_tier', label: 'Active tariff tier', format: 'word' },
];

/**
 * Home Assistant paths are entity ids (the existing `entityId`
 * convention). The list below seeds the Inspector autocomplete with the
 * entity ids already used across the catalog/templates plus the common
 * solar domains; any other entity id can be typed free-form.
 */
export const HOME_ASSISTANT_KNOWN_PATHS: KnownPath[] = [
  { path: 'sensor.solar_output', label: 'Solar output', unit: 'W', format: 'number', decimals: 0 },
  { path: 'sensor.solar_power', label: 'Solar power', unit: 'W', format: 'number', decimals: 0 },
  { path: 'sensor.battery_soc', label: 'Battery SoC', unit: '%', format: 'percent', decimals: 0 },
  { path: 'sensor.battery_power', label: 'Battery power', unit: 'W', format: 'number', decimals: 0 },
  { path: 'sensor.battery_voltage', label: 'Battery voltage', unit: 'V', format: 'number', decimals: 1 },
  { path: 'sensor.battery_temperature', label: 'Battery temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'sensor.grid_power', label: 'Grid power', unit: 'W', format: 'number', decimals: 0 },
  { path: 'sensor.load_power', label: 'Load power', unit: 'W', format: 'number', decimals: 0 },
  { path: 'sensor.generator_power', label: 'Generator power', unit: 'W', format: 'number', decimals: 0 },
  { path: 'sensor.interior_temp', label: 'Interior temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'sensor.warp_core_temp', label: 'Warp core temperature', unit: '°C', format: 'number', decimals: 1 },
  { path: 'sensor.shield_integrity', label: 'Shield integrity', unit: '%', format: 'percent', decimals: 0 },
  { path: 'sensor.deflector_grid', label: 'Deflector grid', format: 'word' },
  { path: 'number.warp_output', label: 'Warp output', unit: '%', format: 'percent', decimals: 0 },
  { path: 'switch.deflector_shields', label: 'Deflector shields', format: 'word' },
  { path: 'switch.containment_field', label: 'Containment field', format: 'word' },
  { path: 'light.living_deck', label: 'Living deck light', format: 'word' },
  { path: 'fan.hepa_core', label: 'HEPA core fan', format: 'word' },
  { path: 'input_boolean.red_alert', label: 'Red alert', format: 'word' },
  { path: 'alarm_control_panel.starfleet', label: 'Alarm panel', format: 'word' },
];

/**
 * Demo snapshot (Phase 6, §5.2): the static values Demo mode shows.
 * Same midday values as the Dec 2026 Power Flow mockup — PV 10.40 kW,
 * home 3.2 kW, battery 75% / 38.4 kWh, generator standby — so a layout
 * designed in Demo mode matches the mockup. Battery power is positive
 * while charging, per the OpenSolarPi convention
 * (`TotalsMetrics.battery_power_w`: positive = charging).
 */
export const DEMO_SNAPSHOT: Record<string, unknown> = {
  site_name: 'Off-Grid Cabin',
  totals: {
    pv_power_w: 10400,
    grid_power_w: 0,
    load_power_w: 3200,
    battery_power_w: 1200,
    battery_soc_pct: 75,
    battery_voltage_v: 51.2,
    battery_current_a: 23.4,
    battery_temp_c: 24.5,
    generator_power_w: 0,
    smart_load_power_w: 0,
    pv_energy_today_kwh: 28.4,
    grid_import_today_kwh: 0,
    grid_export_today_kwh: 0,
    load_energy_today_kwh: 9.7,
    battery_charge_today_kwh: 6.8,
    battery_discharge_today_kwh: 0,
    generator_energy_today_kwh: 0,
    estimated_savings_today_usd: 4.12,
  },
  inverters: [
    {
      id: 'inverter_1',
      name: 'RX-12K',
      model: 'RUiXU RX-12K',
      online: true,
      device_mode: 'Normal',
      pv_total_power_w: 10400,
      grid_power_w: 0,
      grid_voltage_l1_v: 120.1,
      grid_frequency_hz: 60.0,
      load_power_w: 3200,
      load_voltage_l1_v: 120.2,
      battery_soc_pct: 75,
      inverter_temp_c: 41.2,
      mppts: [
        { index: 0, power_w: 2680, voltage_v: 402, current_a: 6.7 },
        { index: 1, power_w: 2610, voltage_v: 398, current_a: 6.6 },
        { index: 2, power_w: 2570, voltage_v: 401, current_a: 6.4 },
        { index: 3, power_w: 2540, voltage_v: 399, current_a: 6.4 },
      ],
    },
  ],
  battery_bank: {
    soc_pct: 75,
    soh_pct: 100,
    remaining_kwh: 38.4,
    full_capacity_kwh: 51.2,
    voltage_v: 51.2,
    power_w: 1200,
    max_temp_c: 24.5,
  },
  system: {
    cpu_temp_c: 52,
    uptime_seconds: 86400,
    disk_used_pct: 31,
  },
};

export const DEMO_KNOWN_PATHS: KnownPath[] = OPENSOLARPI_KNOWN_PATHS.map((p) => ({
  ...p,
  label: `${p.label} (demo)`,
}));

/** Autocomplete suggestions for a binding source. */
export function knownPathsForSource(
  source: WidgetBinding['source'],
): KnownPath[] {
  if (source === 'opensolarpi') return OPENSOLARPI_KNOWN_PATHS;
  if (source === 'home-assistant') return HOME_ASSISTANT_KNOWN_PATHS;
  return DEMO_KNOWN_PATHS;
}

/** The known-path entry for a binding, if the path is a listed one. */
export function knownPathForBinding(binding: WidgetBinding): KnownPath | undefined {
  return knownPathsForSource(binding.source).find((p) => p.path === binding.path);
}

export interface ResolvedBinding {
  /** Raw value read from the snapshot (number | string | boolean | null). */
  raw: unknown;
  /** Numeric value when the raw value is a finite number, else null.
   *  In the API's unit (watts for power paths) — the power-flow
   *  widget's own formatter converts it. */
  numeric: number | null;
  /** Scaled numeric value in the displayed unit (kW for power paths) —
   *  what readouts/gauges/sliders print. Null for word bindings. */
  displayNumeric: number | null;
  /** Display text for the value (formatted, or '' when missing). */
  text: string;
  /** Threshold status for numeric values; 'nominal' otherwise. */
  status: 'nominal' | 'caution' | 'alert';
  /** True when the snapshot had no value at this path. */
  missing: boolean;
}

/** Format a raw value per the binding: number with decimals + unit,
 *  percent with `%`, word as text (booleans read ON/OFF). */
export function formatBindingValue(raw: unknown, binding: WidgetBinding): string {
  const format = binding.format ?? knownPathForBinding(binding)?.format ?? 'number';
  if (raw == null) return '';
  if (format === 'word') {
    if (typeof raw === 'boolean') return raw ? 'ON' : 'OFF';
    return String(raw);
  }
  const numeric = typeof raw === 'number' ? raw : Number(raw);
  if (!Number.isFinite(numeric)) return String(raw);
  const scale =
    format === 'percent'
      ? 1
      : binding.scale ?? knownPathForBinding(binding)?.scale ?? 1;
  const decimals =
    binding.decimals ?? knownPathForBinding(binding)?.decimals ?? (format === 'percent' ? 0 : 1);
  const text = (numeric * scale).toFixed(decimals);
  if (format === 'percent') return `${text}%`;
  const unit = binding.unit ?? knownPathForBinding(binding)?.unit ?? '';
  return unit ? `${text} ${unit}` : text;
}

/** Threshold status for a numeric value: >= alert → alert,
 *  >= warn → caution, else nominal. Non-numeric values are nominal.
 *  Callers pass the DISPLAYED (scaled) value, so thresholds are set
 *  in the unit the user sees (kW, not W). */
export function bindingStatus(
  numeric: number | null,
  binding: WidgetBinding,
): 'nominal' | 'caution' | 'alert' {
  if (numeric == null || !Number.isFinite(numeric)) return 'nominal';
  const { warn, alert } = binding.thresholds ?? {};
  if (alert != null && numeric >= alert) return 'alert';
  if (warn != null && numeric >= warn) return 'caution';
  return 'nominal';
}

/**
 * Resolve a binding against a snapshot. `snapshot` is null (no data yet)
 * → missing. A path that reads no value → missing. The caller decides
 * what missing means in context (demo value in the editor, `—` in
 * preview); this function never invents a value.
 */
export function resolveBinding(
  binding: WidgetBinding,
  snapshot: Record<string, unknown> | null,
): ResolvedBinding {
  const raw = snapshot ? getPathValue(snapshot, binding.path) : undefined;
  if (raw == null) {
    return { raw: null, numeric: null, displayNumeric: null, text: '', status: 'nominal', missing: true };
  }
  const numeric = typeof raw === 'number' && Number.isFinite(raw) ? raw : null;
  const format = binding.format ?? knownPathForBinding(binding)?.format ?? 'number';
  const scale =
    format === 'percent'
      ? 1
      : binding.scale ?? knownPathForBinding(binding)?.scale ?? 1;
  const displayNumeric = numeric == null ? null : numeric * scale;
  return {
    raw,
    numeric,
    displayNumeric,
    text: formatBindingValue(raw, binding),
    status: bindingStatus(displayNumeric, binding),
    missing: false,
  };
}

/** Worst severity across several statuses (§5.3: severity-filtered). */
export function worstStatus(
  statuses: Array<'nominal' | 'caution' | 'alert'>,
): 'nominal' | 'caution' | 'alert' {
  if (statuses.includes('alert')) return 'alert';
  if (statuses.includes('caution')) return 'caution';
  return 'nominal';
}
