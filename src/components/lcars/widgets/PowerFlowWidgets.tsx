import React from "react";
import { resolveColor } from "../../../data/themes";
import type { LcarsThemePalette, LcarsWidget } from "../../../types/lcars";
import { knownPathForBinding, type LiveData } from "../../../utils/bindings";
import {
  POWER_FLOW_BATTERY_ICON_H,
  POWER_FLOW_INVERTER_ICON_H,
  POWER_FLOW_KIND_ALT_COLORS,
  POWER_FLOW_KIND_COLORS,
  POWER_FLOW_STRING_BAR_H,
  fitStateLine,
  flowArrowSize,
  flowDashPattern,
  formatPower,
  formatSecondary,
  inverterSpecForModel,
  inverterSpecLines,
  layoutPowerFlow,
  powerFlowReferencesValid,
  powerNodeContentHeight,
  powerNodeSpecLines,
  resolveSolarStrings,
  truncateText,
} from "../../../utils/powerFlow";
import type { ResolvedTypography } from "../../../utils/typography";
import { DemoBadge, liveValueFor, textStyle, useElementSize } from "./shared";


/**
 * RUiXU RX-LFP48100H front panel, redrawn as original artwork from
 * manufacturer reference imagery of the real unit (photo itself not
 * embedded): pale-grey 3U rack chassis, tube handles outboard of the
 * rack ears, two red positive terminals stacked vertically on the
 * left (positive over positive), two black negative terminals stacked
 * vertically on the right (negative over negative), ground stud below
 * the positives, large RUiXU wordmark with red dot on the i, model
 * line beneath, and the bottom-centre cluster — dry-contact block,
 * RST / M-S indicators, stacked CAN up/down RJ45s, red ADD DIP bank,
 * RUN/ALM/SOC LEDs — with the ON/OFF rocker below the negatives.
 */
export const RuixuBatteryIcon: React.FC<{ uid: string; width?: number }> = ({ uid, width = 190 }) => {
  const h = Math.round(width * 0.24);
  const g = (n: string) => `${n}-${uid}`;
  const terminal = (cx: number, cy: number, kind: 'red' | 'blk') => (
    <g key={`${kind}-${cy}`}>
      <rect x={cx - 8} y={cy - 6.5} width="16" height="13" rx="2" fill={kind === 'red' ? '#c1271a' : '#1c1e21'} stroke={kind === 'red' ? '#6d0d05' : '#000'} strokeWidth="0.7" />
      {[[-6, -4.5], [6, -4.5], [-6, 4.5], [6, 4.5]].map(([dx, dy]) => (
        <circle key={`${dx}-${dy}`} cx={cx + dx} cy={cy + dy} r="1.1" fill="#c9ccd0" stroke="#55585f" strokeWidth="0.4" />
      ))}
      <circle cx={cx} cy={cy} r="5" fill={`url(#${g(kind)})`} stroke={kind === 'red' ? '#5d0a05' : '#000'} strokeWidth="0.8" />
      <circle cx={cx} cy={cy} r="2.3" fill={kind === 'red' ? '#7d0f08' : '#050607'} stroke={kind === 'red' ? '#e05244' : '#4a4d53'} strokeWidth="0.7" />
      <ellipse cx={cx - 1.8} cy={cy - 2} rx="1.6" ry="1" fill="#fff" opacity="0.55" />
    </g>
  );
  return (
    <svg width={width} height={h} viewBox="0 0 200 48" role="img" aria-label="RUiXU RX-LFP48100H battery front panel" className="shrink-0">
      <defs>
        <linearGradient id={g('face')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#eef0f1" /><stop offset="55%" stopColor="#dde0e2" />
          <stop offset="100%" stopColor="#c2c6ca" />
        </linearGradient>
        <radialGradient id={g('red')} cx="0.35" cy="0.3" r="0.95">
          <stop offset="0%" stopColor="#ff9a8a" /><stop offset="45%" stopColor="#d92c1e" /><stop offset="100%" stopColor="#7d0f08" />
        </radialGradient>
        <radialGradient id={g('blk')} cx="0.35" cy="0.3" r="0.95">
          <stop offset="0%" stopColor="#777c84" /><stop offset="45%" stopColor="#2b2e33" /><stop offset="100%" stopColor="#050607" />
        </radialGradient>
        <linearGradient id={g('tube')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stopColor="#5c6067" /><stop offset="45%" stopColor="#d7dade" /><stop offset="100%" stopColor="#6f737a" />
        </linearGradient>
      </defs>
      {/* tube handles outboard of the rack ears */}
      <path d="M12 10 H5 a3 3 0 0 0 -3 3 v22 a3 3 0 0 0 3 3 h7" fill="none" stroke={`url(#${g('tube')})`} strokeWidth="2.6" />
      <path d="M188 10 h7 a3 3 0 0 1 3 3 v22 a3 3 0 0 1 -3 3 h-7" fill="none" stroke={`url(#${g('tube')})`} strokeWidth="2.6" />
      {/* rack ears */}
      <rect x="10" y="4" width="7" height="40" fill="#cfd3d7" stroke="#7c8087" strokeWidth="0.6" />
      <rect x="183" y="4" width="7" height="40" fill="#cfd3d7" stroke="#7c8087" strokeWidth="0.6" />
      {[10, 38].map((y) => (<g key={y} fill="#8b8f96" stroke="#55585f" strokeWidth="0.4"><circle cx="13.5" cy={y} r="1.6" /><circle cx="186.5" cy={y} r="1.6" /></g>))}
      {/* chassis front face */}
      <rect x="17" y="3" width="166" height="42" fill={`url(#${g('face')})`} stroke="#7c8087" strokeWidth="0.8" />
      <rect x="17" y="3" width="166" height="2.5" fill="#fff" opacity="0.6" />
      <rect x="17" y="42.5" width="166" height="2.5" fill="#000" opacity="0.14" />
      {/* two red positives stacked vertically, left; ground below */}
      {terminal(28, 13, 'red')}
      {terminal(28, 27.5, 'red')}
      <text x="38.5" y="16.5" fontSize="8" fontWeight="700" fill="#23262b" fontFamily="Arial, sans-serif">+</text>
      <text x="38.5" y="31" fontSize="8" fontWeight="700" fill="#23262b" fontFamily="Arial, sans-serif">+</text>
      <g stroke="#3c4046" strokeWidth="0.8" fill="none">
        <circle cx="28" cy="39.5" r="2.6" /><path d="M28 37.8 v2.4 M25.9 40.2 h4.2 M26.6 41.4 h2.8" />
      </g>
      {/* wordmark + model + contact line */}
      <text x="45" y="21" fontSize="16.5" fontWeight="800" letterSpacing="0.4" fill="#1d1f23" fontFamily="Arial, sans-serif">RUiXU</text>
      <rect x="71.5" y="7.2" width="3.4" height="3.4" fill="#d92c1e" />
      <text x="45" y="29.5" fontSize="5.9" fontWeight="600" letterSpacing="0.2" fill="#23262b" fontFamily="Arial, sans-serif">RX-LFP48100-H 51.2V100AH</text>
      <text x="45" y="35" fontSize="3.3" fill="#4a4d53" fontFamily="Arial, sans-serif">www.ruixubattery.com | sales@ruixubattery.com</text>
      {/* bottom-centre cluster: dry contact, RST, M/S */}
      <rect x="76" y="38.5" width="13" height="4.6" rx="0.8" fill="#23262b" />
      {[78, 80.8, 83.6, 86.4].map((x) => (<rect key={x} x={x} y="39.6" width="1.7" height="2.4" fill="#9ea3a9" />))}
      <circle cx="93.5" cy="40.8" r="1.15" fill="#3c4046" />
      <circle cx="99" cy="40.8" r="1.15" fill="#37d67a" stroke="#1d7a44" strokeWidth="0.4" />
      {/* stacked CAN up / down RJ45s */}
      {[29.5, 37].map((y) => (
        <g key={y}>
          <rect x="105" y={y} width="8" height="6.6" rx="0.7" fill="#14161a" stroke="#565b63" strokeWidth="0.5" />
          <rect x="106.4" y={y + 1} width="5.2" height="3.4" fill="#2e3238" />
          {[107, 108.6, 110.2].map((x) => (<line key={x} x1={x} y1={y + 1} x2={x} y2={y + 2.6} stroke="#c9a227" strokeWidth="0.55" />))}
        </g>
      ))}
      {/* red ADD DIP bank */}
      <rect x="117" y="38.3" width="12" height="5" rx="0.8" fill="#c1271a" stroke="#6d0d05" strokeWidth="0.5" />
      {[118.4, 120.6, 122.8, 125, 127.2].map((x, i) => (<rect key={x} x={x} y={i % 2 ? 40.6 : 39.1} width="1.5" height="2" fill="#f2f3f4" />))}
      {/* RUN / ALM / SOC LEDs */}
      <circle cx="133" cy="40.8" r="1.2" fill="#37d67a" stroke="#1d7a44" strokeWidth="0.4" />
      <circle cx="137.5" cy="40.8" r="1.2" fill="#8b8f96" stroke="#55585f" strokeWidth="0.4" />
      {[143, 146.6, 150.2, 153.8].map((x) => (<circle key={x} cx={x} cy="40.8" r="1.2" fill="#37d67a" stroke="#1d7a44" strokeWidth="0.4" />))}
      {/* two black negatives stacked vertically, right */}
      {terminal(172, 13, 'blk')}
      {terminal(172, 27.5, 'blk')}
      <text x="158.5" y="16.5" fontSize="8" fontWeight="700" fill="#23262b" fontFamily="Arial, sans-serif">−</text>
      <text x="158.5" y="31" fontSize="8" fontWeight="700" fill="#23262b" fontFamily="Arial, sans-serif">−</text>
      {/* ON/OFF rocker below the negatives */}
      <rect x="165" y="36.5" width="14" height="7" rx="1" fill="#14161a" stroke="#000" strokeWidth="0.6" />
      <rect x="166" y="37.5" width="5.5" height="5" rx="0.7" fill="#2e3238" />
      <text x="168.7" y="41.6" textAnchor="middle" fontSize="3.6" fill="#e8eaec" fontFamily="Arial, sans-serif">−</text>
      <circle cx="175.2" cy="40" r="1.25" fill="none" stroke="#e8eaec" strokeWidth="0.6" />
    </svg>
  );
};


/**
 * Isometric solar panel: a tilted panel drawn in axonometric
 * projection — parallelogram cell field with a cell grid, aluminium
 * frame, junction box and mounting legs — so a solar string reads as
 * hardware, not a plain box.
 */
export const SolarPanelIcon: React.FC<{ uid: string; width?: number }> = ({ uid, width = 120 }) => {
  const h = Math.round(width * 0.52);
  const g = (n: string) => `${n}-${uid}`;
  // Panel corners (tilted plane): back-left, back-right, front-right, front-left.
  const A = [34, 6], B = [104, 6], C = [88, 40], D = [18, 40];
  const lerp = (p: number[], q: number[], t: number) => [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t];
  const cols = 6, rows = 3;
  const grid: React.ReactNode[] = [];
  for (let i = 1; i < cols; i += 1) {
    const t = i / cols;
    const p1 = lerp(A, B, t), p2 = lerp(D, C, t);
    grid.push(<line key={`c${i}`} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="#9fc4e8" strokeWidth="0.9" opacity="0.85" />);
  }
  for (let i = 1; i < rows; i += 1) {
    const t = i / rows;
    const p1 = lerp(A, D, t), p2 = lerp(B, C, t);
    grid.push(<line key={`r${i}`} x1={p1[0]} y1={p1[1]} x2={p2[0]} y2={p2[1]} stroke="#9fc4e8" strokeWidth="0.9" opacity="0.85" />);
  }
  const pts = (arr: number[][]) => arr.map((p) => p.join(',')).join(' ');
  return (
    <svg width={width} height={h} viewBox="0 0 120 62" role="img" aria-label="Solar panel" className="shrink-0">
      <defs>
        <linearGradient id={g('cells')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#2e6db4" /><stop offset="45%" stopColor="#17457e" />
          <stop offset="100%" stopColor="#0b2a52" />
        </linearGradient>
        <linearGradient id={g('frame')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="#e8eaec" /><stop offset="100%" stopColor="#8b8f96" />
        </linearGradient>
      </defs>
      {/* mounting legs + ground shadow */}
      <ellipse cx="61" cy="57" rx="42" ry="3.4" fill="#000" opacity="0.35" />
      <path d="M34 38 L28 56 M88 38 L94 56" stroke="#6f737a" strokeWidth="3" strokeLinecap="round" />
      <path d="M28 56 H94" stroke="#55585f" strokeWidth="2.4" strokeLinecap="round" />
      {/* panel thickness (front edge) */}
      <polygon points={pts([D, C, [88, 44], [18, 44]])} fill="#3c4046" />
      {/* frame then cell field */}
      <polygon points={pts([A, B, C, D])} fill={`url(#${g('frame')})`} stroke="#45484e" strokeWidth="1" />
      <polygon points={pts([[37, 8.5], [101, 8.5], [86.5, 37.5], [21.5, 37.5]])} fill={`url(#${g('cells')})`} />
      {grid}
      {/* glass glint */}
      <polygon points={pts([[52, 8.5], [72, 8.5], [52, 37.5], [38, 37.5]])} fill="#fff" opacity="0.13" />
      {/* junction box + cable */}
      <rect x="56" y="41" width="12" height="5" rx="1" fill="#23262b" stroke="#45484e" strokeWidth="0.6" />
      <path d="M68 43.5 q10 2 12 9" fill="none" stroke="#23262b" strokeWidth="1.8" />
    </svg>
  );
};

export const PowerFlowWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const { ref, width, height } = useElementSize();
  const rawNodes = widget.nodes ?? [];
  const edges = widget.edges ?? [];
  const { valid } = powerFlowReferencesValid(rawNodes, edges);

  // Live values (§5.1, Phase 6): a bound node's value follows its
  // binding. A battery node bound to a percent path (SoC) resolves into
  // the secondary value instead of the power value. An unavailable
  // value (stale/error in preview) renders `—` and feeds 0 W into the
  // flow math, so edges dim instead of showing a frozen number. A
  // threshold breach renders the node as a fault.
  const effectiveNodes = rawNodes.map((node) => {
    const live = liveValueFor(node.binding, liveData, isPreview);
    if (!live.bound) return { node, unavailable: false, demo: false };
    if (live.unavailable) {
      return { node: { ...node, value: 0 }, unavailable: true, demo: false };
    }
    if (live.numeric == null) return { node, unavailable: false, demo: live.demo };
    const isPercent =
      node.binding?.format === 'percent' ||
      (node.binding ? knownPathForBinding(node.binding)?.format === 'percent' : false);
    const state = live.status === 'alert' ? 'fault' : node.state;
    if (node.kind === 'battery' && isPercent) {
      return {
        node: { ...node, secondaryValue: live.displayNumeric ?? undefined, secondaryUnit: '%', state },
        unavailable: false,
        demo: live.demo,
      };
    }
    return { node: { ...node, value: live.numeric, state }, unavailable: false, demo: live.demo };
  });
  const nodes = effectiveNodes.map((e) => e.node);
  const unavailableIds = new Set(
    effectiveNodes.filter((e) => e.unavailable).map((e) => e.node.id),
  );
  const anyDemoNode = !isPreview && effectiveNodes.some((e) => e.demo);

  // Per-string solar graphs: resolved once per render from the live
  // snapshot (the demo snapshot in the editor). Stale/error in preview
  // → nulls, so the bars show `—` instead of a frozen number.
  const stringsUnavailable =
    liveData != null &&
    (liveData.status === 'stale' ||
      liveData.status === 'error' ||
      liveData.snapshot == null);
  const solarStrings = resolveSolarStrings(
    widget,
    liveData?.snapshot ?? null,
    stringsUnavailable,
  );
  const solarStringBars: Record<string, number> = {};
  for (const n of nodes) {
    if (n.kind === 'solar') {
      solarStringBars[n.id] = solarStrings.visible.filter(Boolean).length;
    }
  }

  // Shared layout math (also used by the HTML export): node boxes scale
  // with the widget, edges are orthogonal L-shaped routes between the
  // facing sides of the two boxes. Each node gets its own height — the
  // inverter node is taller (pictogram + spec lines), a solar node with
  // string bars is taller still.
  const layout =
    width > 0 && height > 0
      ? layoutPowerFlow(width, height, nodes, edges, typo.value, typo.sublabel, {
          flowWidthExtra: widget.flowWidthExtra ?? 0,
          stringBars: solarStringBars,
        })
      : { nodes: [] as never[], edges: [] as never[] };

  return (
    <div ref={ref} className="w-full h-full relative overflow-hidden select-none">
      {width > 0 && height > 0 && (
        <svg
          width={width}
          height={height}
          viewBox={`0 0 ${width} ${height}`}
          className="block"
          role="img"
          aria-label={widget.label || 'Power flow diagram'}
        >
          <defs>
            {/* One marker per edge, not per node: a node can feed two
                edges at different widths (inverter → home and
                inverter → battery), and the arrowhead scales with its
                own edge's line width — a shared marker would size one
                of them wrong. `flowShowArrow: false` hides the
                arrowheads entirely (default on): at big widths the
                scaled-up arrow can look odd, so a clean line is an
                option. */}
            {widget.flowShowArrow !== false &&
              layout.edges.map((laid) => {
                const fromNode = nodes.find((n) => n.id === laid.edge.from);
                const kindColor = resolveColor(
                  theme,
                  POWER_FLOW_KIND_COLORS[fromNode?.kind ?? 'solar'],
                );
                const size = flowArrowSize(laid.width);
                return (
                  <marker
                    key={`arrow-${laid.edge.from}-${laid.edge.to}`}
                    id={`pf-arrow-${widget.id}-${laid.edge.from}-${laid.edge.to}`}
                    viewBox="0 0 14 14"
                    refX="11"
                    refY="7"
                    markerWidth={size}
                    markerHeight={size}
                    markerUnits="userSpaceOnUse"
                    orient="auto-start-reverse"
                  >
                    <path d="M 0 0 L 14 7 L 0 14 z" fill={kindColor} />
                  </marker>
                );
              })}
          </defs>

          {/* Edges under the nodes. Animated flow reads as moving
              segments: the solid base line in the kind colour, with a
              dashed overlay in the kind's second accent marching along
              it (default on; `flowAlternateColors: false` keeps the
              old single-colour dashed line). */}
          {layout.edges.map((laid, idx) => {
            const { edge, d, idle, width: edgeW, duration } = laid;
            const fromNode = nodes.find((n) => n.id === edge.from);
            const edgeColor = resolveColor(
              theme,
              fromNode ? POWER_FLOW_KIND_COLORS[fromNode.kind] : 'primary',
            );
            const altColor = resolveColor(
              theme,
              fromNode ? POWER_FLOW_KIND_ALT_COLORS[fromNode.kind] : 'highlight',
            );
            const animate = widget.animated && edge.animated !== false && duration != null;
            const alternate = widget.flowAlternateColors !== false;
            // The dash pattern scales with the edge width
            // (flowDashPattern): a fixed 6 6 pattern with round caps
            // closes its gaps entirely once the line is 6 px wide, and
            // the animation vanishes into a solid line.
            const dash = flowDashPattern(edgeW);
            return (
              <g key={`${edge.from}-${edge.to}-${idx}`} opacity={idle ? 0.35 : 1}>
                <path
                  d={d}
                  fill="none"
                  stroke={edgeColor}
                  strokeWidth={edgeW}
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  strokeDasharray={animate && !alternate ? `${dash.dash} ${dash.gap}` : undefined}
                  markerEnd={
                    widget.flowShowArrow !== false
                      ? `url(#pf-arrow-${widget.id}-${edge.from}-${edge.to})`
                      : undefined
                  }
                >
                  {animate && !alternate && (
                    <animate
                      attributeName="stroke-dashoffset"
                      from="0"
                      to={`-${dash.period}`}
                      dur={`${duration}s`}
                      repeatCount="indefinite"
                    />
                  )}
                </path>
                {animate && alternate && (
                  <path
                    d={d}
                    fill="none"
                    stroke={altColor}
                    strokeWidth={edgeW}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    strokeDasharray={`${dash.dash} ${dash.gap}`}
                  >
                    <animate
                      attributeName="stroke-dashoffset"
                      from="0"
                      to={`-${dash.period}`}
                      dur={`${duration}s`}
                      repeatCount="indefinite"
                    />
                  </path>
                )}
              </g>
            );
          })}

          {/* Nodes — each box has its own height (layout). Content
              stacks down from the header: inverter pictogram, big
              value, secondary, spec lines (inverter) / string bars
              (solar), state line pinned to the bottom. */}
          {layout.nodes.map(({ node, x0, y0, boxW: nodeW, boxH: nodeH }) => {
            const kindColor = resolveColor(theme, POWER_FLOW_KIND_COLORS[node.kind]);
            const fault = node.state === 'fault';
            const border = fault ? resolveColor(theme, 'alert') : kindColor;
            const headerH = 24;
            const isInverter = node.kind === 'inverter';
            const spec = isInverter
              ? inverterSpecForModel(node.model ?? node.sublabel)
              : null;
            const specLines = spec ? inverterSpecLines(spec) : [];
            // Cursor down the node body: icon row, then the value.
            const isBattery = node.kind === 'battery' && node.model === 'RX-LFP48100H';
            const contentY = y0 + headerH + (isInverter ? POWER_FLOW_INVERTER_ICON_H + 6 : isBattery ? POWER_FLOW_BATTERY_ICON_H + 6 : node.kind === 'solar' ? 40 : 0);
            const valueY = contentY + typo.value * 0.95;
            const secondary = formatSecondary(node.secondaryValue, node.secondaryUnit);
            const afterValueY = valueY + typo.sublabel * 1.5;
            const secondaryY = secondary ? afterValueY : null;
            const afterSecondaryY =
              secondaryY != null ? secondaryY + typo.sublabel * 1.5 : afterValueY;
            const isSolar = node.kind === 'solar';
            const stringMax = isSolar
              ? Math.max(
                  0,
                  ...solarStrings.values
                    .map((v, i) => (solarStrings.visible[i] && v != null ? v : 0)),
                )
              : 0;
            // Visible strings packed in order — a hidden string leaves
            // no gap row, so the bars always fit the layout's height.
            const visibleStrings = isSolar
              ? solarStrings.values
                  .map((v, i) => ({ index: i, value: v }))
                  .filter((s) => solarStrings.visible[s.index])
              : [];
            return (
              <g key={node.id} opacity={node.state === 'idle' ? 0.7 : 1}>
                <rect
                  x={x0}
                  y={y0}
                  width={nodeW}
                  height={nodeH}
                  rx="10"
                  fill="#050507"
                  stroke={border}
                  strokeWidth="2"
                />
                <rect
                  x={x0}
                  y={y0}
                  width={nodeW}
                  height={headerH}
                  rx="10"
                  fill={border}
                />
                <rect
                  x={x0}
                  y={y0 + headerH - 10}
                  width={nodeW}
                  height="10"
                  fill={border}
                />
                <text
                  x={x0 + 8}
                  y={y0 + headerH / 2 + typo.label * 0.35}
                  fill={theme.textOnBlock}
                  fontSize={typo.label}
                  fontWeight="700"
                  fontFamily="Antonio, sans-serif"
                  letterSpacing="1"
                >
                  {truncateText(node.label, nodeW - 16, typo.label)}
                </text>
                {isInverter && (
                  <g transform={`translate(${x0 + nodeW / 2}, ${y0 + headerH + 3})`}>
                    {/* Mini pictogram of the physical inverter unit —
                        wall-mount box with display + LEDs, vent lines
                        and cable glands below. Same schematic spirit
                        as the battery pods; the generic unit silhouette
                        for models with no specific drawing. */}
                    <rect x={-22} y={0} width={44} height={26} rx={3} fill="#050507" stroke={kindColor} strokeWidth={1.5} />
                    <rect x={-8} y={4} width={16} height={7} rx={1} fill={kindColor} opacity={0.3} stroke={kindColor} strokeWidth={0.75} />
                    <circle cx={-15} cy={7.5} r={1.2} fill={kindColor} />
                    <circle cx={15} cy={7.5} r={1.2} fill={kindColor} />
                    <line x1={-16} y1={15} x2={16} y2={15} stroke={kindColor} strokeWidth={1} opacity={0.5} />
                    <line x1={-16} y1={18} x2={16} y2={18} stroke={kindColor} strokeWidth={1} opacity={0.5} />
                    <line x1={-16} y1={21} x2={16} y2={21} stroke={kindColor} strokeWidth={1} opacity={0.5} />
                    <rect x={-12} y={26} width={5} height={3} fill={kindColor} opacity={0.7} />
                    <rect x={7} y={26} width={5} height={3} fill={kindColor} opacity={0.7} />
                  </g>
                )}
                {isBattery && (
                  <g transform={`translate(${x0 + nodeW / 2 - Math.min(nodeW - 16, 190) / 2}, ${y0 + headerH + 3})`}>
                    <RuixuBatteryIcon uid={`${widget.id}-${node.id}`} width={Math.min(nodeW - 16, 190)} />
                  </g>
                )}
                {node.kind === 'solar' && (
                  <g transform={`translate(${x0 + nodeW / 2 - 36}, ${y0 + headerH + 1})`}>
                    <SolarPanelIcon uid={`${widget.id}-${node.id}`} width={72} />
                  </g>
                )}
                <text
                  x={x0 + nodeW / 2}
                  y={valueY}
                  textAnchor="middle"
                  fill={fault ? resolveColor(theme, 'alert') : kindColor}
                  fontSize={typo.value}
                  fontWeight="700"
                  fontFamily="Antonio, sans-serif"
                >
                  {unavailableIds.has(node.id) ? '—' : formatPower(node.value)}
                </text>
                {secondary && secondaryY != null && (
                  <text
                    x={x0 + nodeW / 2}
                    y={secondaryY}
                    textAnchor="middle"
                    fill={theme.textOnDark}
                    fontSize={typo.sublabel}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {secondary}
                  </text>
                )}
                {specLines.map((line, i) => (
                  <text
                    key={line}
                    x={x0 + nodeW / 2}
                    y={afterSecondaryY + i * typo.sublabel * 1.5}
                    textAnchor="middle"
                    fill={theme.textOnDark}
                    fontSize={typo.sublabel}
                    fontFamily="JetBrains Mono, monospace"
                  >
                    {line}
                  </text>
                ))}
                {isSolar &&
                  visibleStrings.map(({ index: i, value: v }, rowIdx) => {
                    const rowTop = afterSecondaryY + 4 + rowIdx * POWER_FLOW_STRING_BAR_H;
                    const trackX = x0 + 34;
                    const trackW = Math.max(0, nodeW - 34 - 62);
                    const fillW = stringMax > 0 && v != null ? (trackW * v) / stringMax : 0;
                    return (
                      <g key={`string-${i}`}>
                        <text
                          x={x0 + 8}
                          y={rowTop + 10}
                          fill={theme.textOnDark}
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {`S${i + 1}`}
                        </text>
                        <rect
                          x={trackX}
                          y={rowTop + 3}
                          width={trackW}
                          height={5}
                          rx={2.5}
                          fill="#ffffff"
                          opacity={0.08}
                        />
                        {fillW > 0 && (
                          <rect
                            x={trackX}
                            y={rowTop + 3}
                            width={fillW}
                            height={5}
                            rx={2.5}
                            fill={kindColor}
                          />
                        )}
                        <text
                          x={x0 + nodeW - 8}
                          y={rowTop + 10}
                          textAnchor="end"
                          fill={theme.textOnDark}
                          fontSize={10}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          {v == null ? '—' : formatPower(v)}
                        </text>
                      </g>
                    );
                  })}
                <text
                  x={x0 + nodeW / 2}
                  y={y0 + nodeH - 8}
                  textAnchor="middle"
                  fill={fault ? resolveColor(theme, 'alert') : theme.textOnDark}
                  fontSize={Math.max(9, typo.sublabel - 2)}
                  fontFamily="Antonio, sans-serif"
                  letterSpacing="1.5"
                >
                  {fitStateLine(node.sublabel, node.state, nodeW - 16, Math.max(9, typo.sublabel - 2))}
                </text>
              </g>
            );
          })}

          {/* Edge labels on top, so a label near a node box stays readable */}
          {layout.edges.map((laid, idx) =>
            laid.edge.label ? (
              <text
                key={`label-${laid.edge.from}-${laid.edge.to}-${idx}`}
                x={laid.labelX}
                y={laid.labelY}
                textAnchor={laid.labelAnchor}
                fill={theme.textOnDark}
                fontSize={Math.max(9, typo.sublabel)}
                fontFamily="JetBrains Mono, monospace"
                letterSpacing="1"
                stroke={theme.background}
                strokeWidth="3"
                paintOrder="stroke"
              >
                {laid.edge.label}
              </text>
            ) : null,
          )}
        </svg>
      )}
      {(!valid || nodes.length === 0) && (
        <div className="absolute inset-0 flex items-center justify-center px-4">
          <span className="font-code text-neutral-500 text-center" style={textStyle(typo.sublabel, typo)}>
            {nodes.length === 0
              ? 'No nodes — pick a preset in the Inspector'
              : 'Edges reference unknown nodes — check the Inspector'}
          </span>
        </div>
      )}
      {anyDemoNode && (
        <div className="absolute top-1 right-1">
          <DemoBadge />
        </div>
      )}
    </div>
  );
};

/**
 * Generic power node (mini-plan Phase 1). One standalone node box: a
 * source, sink, storage or converter with toggleable content blocks.
 * Same visual language as a node in the old power-flow widget (header
 * bar, big value, secondary, spec lines, string bars, state line) but
 * rendered as HTML, so it is a first-class widget — freely placed,
 * resized and grouped. The box is sized to its content height
 * (powerNodeContentHeight) and scaled down only when the grid cell is
 * shorter, so text never overflows — the same scale-to-fit rule as the
 * hero readout.
 */
export const PowerNodeWidget: React.FC<{
  widget: LcarsWidget;
  theme: LcarsThemePalette;
  typo: ResolvedTypography;
  liveData?: LiveData;
  isPreview: boolean;
}> = ({ widget, theme, typo, liveData, isPreview }) => {
  const { ref, width, height } = useElementSize();
  const primary = resolveColor(theme, widget.color);

  // Live value (§5.1, Phase 6): same rules as a node in the old widget —
  // a bound value follows its binding; a percent binding on a storage
  // node resolves into the secondary value; stale/error in preview
  // renders `—`; a threshold breach renders the node as a fault.
  const live = liveValueFor(widget.binding, liveData, isPreview);
  let value = widget.value ?? 0;
  let secondaryValue = widget.powerNodeSecondaryValue;
  let secondaryUnit = widget.powerNodeSecondaryUnit;
  let state = widget.powerNodeState ?? 'active';
  let unavailable = false;
  if (live.bound) {
    if (live.unavailable) {
      value = 0;
      unavailable = true;
    } else if (live.numeric != null) {
      const isPercent =
        widget.binding?.format === 'percent' ||
        (widget.binding ? knownPathForBinding(widget.binding)?.format === 'percent' : false);
      if (widget.powerNodeRole === 'storage' && isPercent) {
        secondaryValue = live.displayNumeric ?? undefined;
        secondaryUnit = '%';
      } else {
        value = live.numeric;
      }
      if (live.status === 'alert') state = 'fault';
    }
  }
  const fault = state === 'fault';
  const border = fault ? resolveColor(theme, 'alert') : primary;

  const showIcon = widget.powerNodeShowIcon !== false && (widget.powerNodeRole === 'converter' || widget.powerNodeKind === 'battery' || widget.powerNodeKind === 'solar');
  const isSolarNode = widget.powerNodeKind === 'solar';
  const isBatteryNode = widget.powerNodeKind === 'battery' && widget.powerNodeModel === 'RX-LFP48100H';
  const specLines = powerNodeSpecLines(widget);
  const secondary = formatSecondary(secondaryValue, secondaryUnit);
  const showSecondary = widget.powerNodeShowSecondary !== false && secondary !== '';

  // Per-string solar graphs: resolved once per render from the live
  // snapshot (the demo snapshot in the editor). Only a solar node shows
  // them — MPPT data is solar. Stale/error in preview → nulls, so the
  // bars show `—` instead of a frozen number.
  const stringsUnavailable =
    liveData != null &&
    (liveData.status === 'stale' || liveData.status === 'error' || liveData.snapshot == null);
  const solarStrings = resolveSolarStrings(
    widget,
    liveData?.snapshot ?? null,
    stringsUnavailable,
  );
  const showStrings = widget.powerNodeKind === 'solar' && widget.powerNodeShowStrings !== false;
  const visibleStrings = showStrings
    ? solarStrings.values
        .map((v, i) => ({ index: i, value: v }))
        .filter((s) => solarStrings.visible[s.index])
    : [];
  const stringMax = Math.max(
    0,
    ...solarStrings.values.map((v, i) => (solarStrings.visible[i] && v != null ? v : 0)),
  );

  // Mini graph: an opt-in block rendering the widget's `bars` as little
  // rows. No bars, no block — a graph is never invented data.
  const graphRows = widget.powerNodeShowGraph === true ? (widget.bars ?? []) : [];
  const graphMax = Math.max(0, ...graphRows.map((b) => b.value));

  const showState = widget.powerNodeShowState !== false;
  const contentH = powerNodeContentHeight(typo.value, typo.sublabel, {
    showIcon,
    iconHeight: isBatteryNode ? POWER_FLOW_BATTERY_ICON_H : isSolarNode ? 52 : undefined,
    showSecondary,
    specLineCount: specLines.length,
    stringBarCount: visibleStrings.length,
    graphRowCount: graphRows.length,
    showState,
  });
  // Scale the whole box down when the grid cell is shorter than the
  // content — never clip. (Same rule as the hero readout.)
  const scale = width > 0 && height > 0 ? Math.min(1, height / contentH) : 1;

  const valueText =
    unavailable
      ? '—'
      : live.numeric == null && live.text != null
        ? live.text
        : formatPower(value);
  const valueColor = fault ? resolveColor(theme, 'alert') : primary;
  const stateLine = fitStateLine(
    widget.sublabel,
    state,
    Math.max(40, width - 16),
    Math.max(9, typo.sublabel - 2),
  );

  // Compact rack-unit rendering for the RX-LFP48100H: ten units stack
  // in short rows, so the generic stacked content (header + icon +
  // value + state) would scale the whole box down to a thumbnail.
  // Instead the box fills its cell like a rack slot: label/value in
  // the header, the unit pictogram centred, red/black busbars down
  // the sides.
  if (isBatteryNode && showIcon) {
    return (
      <div ref={ref} className="w-full h-full overflow-hidden select-none">
        {width > 0 && height > 0 && (
          <div
            className="w-full h-full flex flex-col rounded-[10px] overflow-hidden relative"
            style={{ backgroundColor: '#0a0b0d', border: `2px solid ${border}`, opacity: state === 'idle' ? 0.7 : 1 }}
          >
            <div className="flex-1 flex items-stretch relative min-h-0 px-4 py-0.5">
              <div className="absolute left-2 top-1 bottom-1 w-[5px] rounded" style={{ background: 'linear-gradient(90deg,#7d0f08,#d92c1e,#ff8a7a)' }} />
              <div className="absolute right-2 top-1 bottom-1 w-[5px] rounded" style={{ background: 'linear-gradient(90deg,#050607,#26282c,#6a6e75)' }} />
              {/* Label/value get their own column beside the
                  pictogram — never absolutely positioned over it, so
                  they cannot overlap the unit at any box size, and
                  the unit keeps the full row height. */}
              <div className="flex flex-col justify-center gap-1 shrink-0 w-[92px] leading-none">
                <span className="font-lcars font-bold truncate" style={{ color: border, ...textStyle(Math.min(typo.label, 12), typo) }}>
                  {widget.label}
                </span>
                <span className="font-lcars font-bold tabular-nums truncate" style={{ color: border, ...textStyle(Math.min(typo.label, 12), typo) }}>
                  {valueText}{secondary ? ` · ${secondary}` : ''}
                </span>
              </div>
              <div className="flex-1 flex items-center justify-center min-w-0">
                <RuixuBatteryIcon uid={widget.id} width={Math.max(90, Math.min(width - 140, (height - 8) * 4.1))} />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={ref} className="w-full h-full flex items-center justify-center overflow-hidden select-none">
      {width > 0 && height > 0 && (
        <div
          className="w-full shrink-0"
          style={{
            height: contentH,
            // Counter the scale on width so the box still fills its
            // grid cell (flow lines anchor to the cell faces; a box
            // shrunk on both axes leaves gaps at every connector).
            width: scale < 1 ? `${100 / scale}%` : undefined,
            transform: scale < 1 ? `scale(${scale})` : undefined,
            transformOrigin: 'center center',
          }}
        >
          <div
            className="w-full h-full flex flex-col rounded-[10px] overflow-hidden"
            style={{
              backgroundColor: '#050507',
              border: `2px solid ${border}`,
              opacity: state === 'idle' ? 0.7 : 1,
            }}
          >
            <div
              className="px-2 flex items-center justify-between font-lcars font-bold shrink-0"
              style={{
                backgroundColor: border,
                color: theme.textOnBlock,
                height: 24,
                ...textStyle(typo.label, typo),
              }}
            >
              <span className="truncate">
                {truncateText(widget.label, Math.max(40, width - 16), typo.label)}
              </span>
              {!isPreview && live.bound && live.demo && <DemoBadge />}
            </div>
            <div className="flex-1 flex flex-col items-center justify-center px-2 min-h-0">
              {showIcon && isBatteryNode && (
                <div className="mb-1.5 max-w-full overflow-hidden">
                  <RuixuBatteryIcon uid={widget.id} width={Math.max(120, Math.min(width - 20, 230))} />
                </div>
              )}
              {showIcon && isSolarNode && (
                <div className="mb-1.5 max-w-full overflow-hidden">
                  <SolarPanelIcon uid={widget.id} width={Math.max(72, Math.min(width - 40, 130))} />
                </div>
              )}
              {showIcon && !isBatteryNode && !isSolarNode && (
                <svg
                  width="44"
                  height="30"
                  viewBox="0 0 44 30"
                  className="shrink-0 mb-1.5"
                  aria-hidden="true"
                >
                  {/* Mini pictogram of the physical inverter unit —
                      same drawing as the inverter node in PowerFlowWidget:
                      wall-mount box with display + LEDs, vent lines and
                      cable glands below. */}
                  <rect x="0" y="0" width="44" height="26" rx="3" fill="#050507" stroke={primary} strokeWidth="1.5" />
                  <rect x="14" y="4" width="16" height="7" rx="1" fill={primary} opacity="0.3" stroke={primary} strokeWidth="0.75" />
                  <circle cx="7" cy="7.5" r="1.2" fill={primary} />
                  <circle cx="37" cy="7.5" r="1.2" fill={primary} />
                  <line x1="6" y1="15" x2="38" y2="15" stroke={primary} strokeWidth="1" opacity="0.5" />
                  <line x1="6" y1="18" x2="38" y2="18" stroke={primary} strokeWidth="1" opacity="0.5" />
                  <line x1="6" y1="21" x2="38" y2="21" stroke={primary} strokeWidth="1" opacity="0.5" />
                  <rect x="10" y="26" width="5" height="3" fill={primary} opacity="0.7" />
                  <rect x="29" y="26" width="5" height="3" fill={primary} opacity="0.7" />
                </svg>
              )}
              <div
                className="font-lcars font-bold tabular-nums text-center leading-none"
                style={{
                  color: valueColor,
                  fontSize: typo.value,
                  lineHeight: `${Math.round(typo.value * 1.15)}px`,
                }}
              >
                {valueText}
              </div>
              {showSecondary && (
                <div
                  className="font-code text-center"
                  style={{
                    color: theme.textOnDark,
                    fontSize: typo.sublabel,
                    lineHeight: `${typo.sublabel * 1.5}px`,
                  }}
                >
                  {secondary}
                </div>
              )}
              {specLines.map((line) => (
                <div
                  key={line}
                  className="font-code text-center truncate max-w-full"
                  style={{
                    color: theme.textOnDark,
                    fontSize: typo.sublabel,
                    lineHeight: `${typo.sublabel * 1.5}px`,
                  }}
                >
                  {line}
                </div>
              ))}
              {visibleStrings.map(({ index: i, value: v }) => {
                const fillPct = stringMax > 0 && v != null ? (v / stringMax) * 100 : 0;
                return (
                  <div
                    key={`string-${i}`}
                    className="w-full flex items-center gap-2"
                    style={{ height: POWER_FLOW_STRING_BAR_H }}
                  >
                    <span
                      className="font-code shrink-0"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 20 }}
                    >
                      {`S${i + 1}`}
                    </span>
                    <div
                      className="flex-1 h-[5px] rounded-full overflow-hidden"
                      style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                    >
                      {fillPct > 0 && (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${fillPct}%`, backgroundColor: primary }}
                        />
                      )}
                    </div>
                    <span
                      className="font-code shrink-0 text-right"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 52 }}
                    >
                      {v == null ? '—' : formatPower(v)}
                    </span>
                  </div>
                );
              })}
              {graphRows.map((bar, rowIdx) => {
                const fillPct = graphMax > 0 ? (bar.value / graphMax) * 100 : 0;
                return (
                  <div
                    key={`${bar.label}-${rowIdx}`}
                    className="w-full flex items-center gap-2"
                    style={{ height: POWER_FLOW_STRING_BAR_H }}
                  >
                    <span
                      className="font-code shrink-0 truncate"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 44 }}
                    >
                      {bar.label}
                    </span>
                    <div
                      className="flex-1 h-[5px] rounded-full overflow-hidden"
                      style={{ backgroundColor: 'rgba(255,255,255,0.08)' }}
                    >
                      {fillPct > 0 && (
                        <div
                          className="h-full rounded-full"
                          style={{ width: `${fillPct}%`, backgroundColor: resolveColor(theme, bar.color) }}
                        />
                      )}
                    </div>
                    <span
                      className="font-code shrink-0 text-right"
                      style={{ fontSize: 10, color: theme.textOnDark, width: 40 }}
                    >
                      {Number.isInteger(bar.value) ? String(bar.value) : bar.value.toFixed(1)}
                    </span>
                  </div>
                );
              })}
            </div>
            {showState && (
              <div
                className="font-lcars text-center shrink-0 truncate px-2"
                style={{
                  color: fault ? resolveColor(theme, 'alert') : theme.textOnDark,
                  fontSize: Math.max(9, typo.sublabel - 2),
                  lineHeight: `${typo.sublabel * 1.5}px`,
                  letterSpacing: '1.5px',
                  paddingBottom: 8,
                }}
              >
                {stateLine}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

/**
 * D-pad (borrowed from LCARdS — see src/utils/dpad.ts for the
 * attribution). Nine fixed segments from the LCARdS 80×80 SVG: four
 * directional arrows, four diagonal corners, one plus-shaped centre.
 * Each segment lights up from its binding (word "on" / non-zero number
 * = active) or its static `active` demo flag when unbound; a threshold
 * breach paints the segment the alert colour. Stale/error in preview
 * dims the segment and shows `—` for its label — never a frozen state.
 * Labels are SVG text, so they scale with the pad; the font is sized
 * in viewBox units from the typography label size and clamped to fit
 * its segment zone. The pad is always square and centred, with the
 * widget label as a caption underneath when set.
 */
