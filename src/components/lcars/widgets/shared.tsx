import React, { useEffect, useRef, useState } from "react";
import { resolveColor } from "../../../data/themes";
import type { CapStyle, LcarsThemePalette, WidgetBinding } from "../../../types/lcars";
import {
  DEMO_SNAPSHOT,
  knownPathForBinding,
  resolveBinding,
  type LiveData,
} from "../../../utils/bindings";
import type { ResolvedTypography } from "../../../utils/typography";

/**
 * Live value resolution for one binding (§5.1, Phase 6).
 *
 * - No binding → `bound: false`, the widget keeps its demo value.
 * - Editor (no `liveData`) or Demo mode → the demo snapshot; the
 *   widget shows its demo value and the caller renders a DEMO marker.
 * - Preview with a live/stale/error snapshot → the live value, or
 *   `unavailable: true` (preview shows `—`, never a frozen number).
 * - Thresholds drive `status`, which the caller maps to a colour.
 */
interface LiveValue {
  bound: boolean;
  /** Formatted display text when a live value is available. */
  text: string | null;
  /** Numeric live value (null for word bindings / missing values). */
  numeric: number | null;
  /** Scaled numeric value in the displayed unit (kW for power paths) —
   *  what readouts, gauges, sliders and hero readouts print. */
  displayNumeric: number | null;
  /** Unit for the numeric value (null = keep the widget's unit). */
  unit: string | null;
  status: 'nominal' | 'caution' | 'alert';
  /** No live value available in preview — show `—`. */
  unavailable: boolean;
  /** Bound but showing the demo value (editor, or demo source). */
  demo: boolean;
}

export function liveValueFor(
  binding: WidgetBinding | undefined,
  liveData: LiveData | undefined,
  isPreview: boolean,
): LiveValue {
  const none: LiveValue = {
    bound: false,
    text: null,
    numeric: null,
    displayNumeric: null,
    unit: null,
    status: 'nominal',
    unavailable: false,
    demo: false,
  };
  if (!binding) return none;
  const demo: LiveValue = {
    bound: true,
    text: null,
    numeric: null,
    displayNumeric: null,
    unit: null,
    status: 'nominal',
    unavailable: false,
    demo: true,
  };
  if (!liveData || liveData.mode === 'demo') {
    // Editor, or Demo preview: resolve against the demo snapshot so a
    // binding that points at a demo path shows the demo value. The
    // widget still counts as "demo" (marker in the editor).
    if (!liveData) return demo;
    const resolved = resolveBinding(binding, DEMO_SNAPSHOT);
    if (resolved.missing) return demo;
    return {
      bound: true,
      text: resolved.text,
      numeric: resolved.numeric,
      displayNumeric: resolved.displayNumeric,
      unit: binding.unit ?? knownPathForBinding(binding)?.unit ?? null,
      status: resolved.status,
      unavailable: false,
      demo: true,
    };
  }
  // Live modes: stale/error/idle, or no snapshot yet, means no live
  // value. The editor falls back to the demo value; preview shows `—`.
  if (
    liveData.status === 'stale' ||
    liveData.status === 'error' ||
    liveData.status === 'idle' ||
    !liveData.snapshot
  ) {
    if (!isPreview) return demo;
    return {
      bound: true,
      text: '—',
      numeric: null,
      displayNumeric: null,
      unit: null,
      status: 'nominal',
      unavailable: true,
      demo: false,
    };
  }
  const resolved = resolveBinding(binding, liveData.snapshot);
  if (resolved.missing) {
    if (!isPreview) return demo;
    return {
      bound: true,
      text: '—',
      numeric: null,
      displayNumeric: null,
      unit: null,
      status: 'nominal',
      unavailable: true,
      demo: false,
    };
  }
  return {
    bound: true,
    text: resolved.text,
    numeric: resolved.numeric,
    displayNumeric: resolved.displayNumeric,
    unit: binding.unit ?? knownPathForBinding(binding)?.unit ?? null,
    status: resolved.status,
    unavailable: false,
    demo: false,
  };
}

/** Decimals for formatting a live numeric value: the binding's own
 *  decimals, else the known path's, else whole numbers for integers. */
export function liveDecimals(binding: WidgetBinding | undefined, numeric: number): number {
  if (binding?.decimals != null) return binding.decimals;
  const known = binding ? knownPathForBinding(binding)?.decimals : undefined;
  if (known != null) return known;
  return Number.isInteger(numeric) ? 0 : 1;
}

/** Value colour from a threshold status: nominal keeps the widget's
 *  own colour, caution goes highlight, alert goes alert (§5.1). */
export function statusValueColor(
  theme: LcarsThemePalette,
  fallback: string,
  status: 'nominal' | 'caution' | 'alert',
): string {
  if (status === 'alert') return resolveColor(theme, 'alert');
  if (status === 'caution') return resolveColor(theme, 'highlight');
  return fallback;
}

/** Tiny "DEMO" marker for bound widgets showing demo values in the
 *  editor (§5.1): the value is static, not live — say so on screen. */
export const DemoBadge: React.FC = () => (
  <span
    className="font-code shrink-0 px-1.5 py-px rounded-sm border border-dashed border-neutral-500 text-neutral-400"
    style={{ fontSize: 9, letterSpacing: '0.08em' }}
    title="Bound to a data source — showing the demo value in the editor"
  >
    DEMO
  </span>
);

/** Inline text style from resolved typography: size + optional line/weight/spacing. */
export function textStyle(
  size: number,
  t: ResolvedTypography,
  extra?: React.CSSProperties,
): React.CSSProperties {
  return {
    fontSize: size,
    lineHeight: t.lineHeight,
    fontWeight: t.fontWeight,
    letterSpacing: t.letterSpacing,
    ...extra,
  };
}

/** Shared canvas for measuring text width (stretch zone-fill). */
let measureCanvas: HTMLCanvasElement | null = null;

function measureTextWidth(text: string, fontSize: number, fontWeight?: number): number {
  if (typeof document === 'undefined') return text.length * fontSize * 0.6;
  measureCanvas ??= document.createElement('canvas');
  const ctx = measureCanvas.getContext('2d');
  if (!ctx) return text.length * fontSize * 0.6;
  ctx.font = `${fontWeight ?? 700} ${fontSize}px Antonio, sans-serif`;
  return ctx.measureText(text).width;
}

/**
 * Label that spreads its letters across `stretch`% of its container width
 * (LCARdS zone-fill model). Measures the container with ResizeObserver and
 * the text with a canvas, then sets letter-spacing so the text fills the
 * target width. Falls back to plain rendering when stretch is unset.
 */
export const StretchedLabel: React.FC<{
  text: string;
  fontSize: number;
  stretch: number;
  fontWeight?: number;
  className?: string;
  style?: React.CSSProperties;
}> = ({ text, fontSize, stretch, fontWeight, className, style }) => {
  const ref = useRef<HTMLSpanElement | null>(null);
  const [spacing, setSpacing] = useState(0);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const update = () => {
      const zoneWidth = el.clientWidth;
      if (zoneWidth <= 0) return;
      const target = (zoneWidth * stretch) / 100;
      const textWidth = measureTextWidth(text, fontSize, fontWeight);
      const gaps = Math.max(1, text.length - 1);
      setSpacing(Math.max(0, (target - textWidth) / gaps));
    };
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, [text, fontSize, stretch, fontWeight]);

  return (
    <span ref={ref} className={className} style={{ ...style, letterSpacing: spacing }}>
      {text}
    </span>
  );
};

export function getCapRadiusClass(capStyle: CapStyle = 'pill'): string {
  switch (capStyle) {
    case 'pill':
      return 'rounded-full';
    case 'left':
      return 'rounded-l-full rounded-r-none';
    case 'right':
      return 'rounded-r-full rounded-l-none';
    case 'square':
      return 'rounded-none';
  }
}

/** Measure an element's box with ResizeObserver (1:1 pixel geometry).
 * Uses borderBoxSize / offsetWidth (layout px, unaffected by the editor's
 * CSS zoom transform) — getBoundingClientRect would return the scaled
 * screen size and break the 1:1 path geometry under zoom. */
export function useElementSize() {
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState({ width: 0, height: 0 });

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const apply = (width: number, height: number) => {
      setSize((prev) =>
        prev.width === width && prev.height === height
          ? prev
          : { width, height },
      );
    };
    const update = (entry?: ResizeObserverEntry) => {
      const box = entry?.borderBoxSize?.[0];
      if (box) {
        apply(box.inlineSize, box.blockSize);
      } else {
        apply(el.offsetWidth, el.offsetHeight);
      }
    };
    update();
    const ro = new ResizeObserver((entries) => update(entries[0]));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  return { ref, width: size.width, height: size.height };
}

/**
 * True two-arc elbow (Phase 2, §3.2). The widget box is measured with
 * ResizeObserver and the SVG path is generated at 1:1 pixel coordinates —
 * a static viewBox with preserveAspectRatio="none" would stretch circular
 * arcs into ellipses on arbitrary grid spans. The old border-radius div
 * approximation is gone; there is no fallback rendering.
 */
