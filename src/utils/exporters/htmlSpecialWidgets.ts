import { resolveColor } from '../../data/themes';
import type { LcarsThemePalette, LcarsWidget, LayoutDocument } from '../../types/lcars';
import {
  POWER_FLOW_INVERTER_ICON_H,
  POWER_FLOW_KIND_ALT_COLORS,
  POWER_FLOW_KIND_COLORS,
  POWER_FLOW_STRING_BAR_H,
  fitStateLine,
  flowArrowSize,
  flowDashPattern,
  flowLineColors,
  flowLineDuration,
  flowLineLabelText,
  flowLineReferencesValid,
  flowLineSourceHasPower,
  flowLineSourceState,
  flowLineWatts,
  flowLineWidth,
  formatPower,
  formatSecondary,
  inverterSpecForModel,
  inverterSpecLines,
  layoutFlowLine,
  layoutPowerFlow,
  powerNodeSpecLines,
  resolveSolarStrings,
  truncateText,
} from '../powerFlow';
import { groupChildren } from '../groups';
import {
  DPAD_VIEWBOX,
  dpadLabelFontUnits,
  dpadSvgInner,
  dpadSvgPx,
  resolveDpadSegments,
} from '../dpad';
import {
  ALERT_CONDITION_PRESETS,
  ALERT_VIEWBOX_H,
  ALERT_VIEWBOX_W,
  alertCycleMs,
  alertSvgInner,
  alertSvgSize,
  alertTextFontUnits,
  alertTrailColor,
} from '../alertSymbol';
import {
  ALERT_BAND_DASH_W,
  alertBandStyle,
  bandDashDelayMs,
  bandDashHeightForWidget,
  bandEffectiveGrow,
  bandEmblemSize,
  bandLayout,
} from '../alertBand';
import {
  LINE_CHART_PLOT_PAD,
  LINE_CHART_TIME_RANGES,
  formatChartLegendValue,
  formatChartValue,
  lineChartDomain,
  lineChartGeometry,
  lineChartSeriesValues,
  lineChartStats,
  lineChartTicks,
  lineChartValueY,
} from '../lineChart';
import type { ResolvedTypography } from '../typography';
import {
  bindingAttr,
  escapeHtml,
  exportWidgetRect,
  typoCss,
} from './shared';

export interface HtmlWidgetRenderContext {
  theme: LcarsThemePalette;
  color: string;
  secColor: string;
  posStyle: string;
  t: ResolvedTypography;
}

/**
 * Render power-flow, telemetry, alert, dpad, group, and chart widgets to
 * standalone HTML. Returns null for standard widgets handled by htmlWidgets.ts.
 */
export function renderSpecialWidgetHtml(
  w: LcarsWidget,
  doc: LayoutDocument,
  ctx: HtmlWidgetRenderContext,
): string | null {
  const { theme, color, secColor, posStyle, t } = ctx;

  switch (w.type) {
    case 'power-flow': {
      // Power-Flow Schematic (Phase 3, §3.1): same layout math as the
      // canvas renderer (src/utils/powerFlow.ts), sized for the
      // preset-derived cell. Animated edges use the CSS dash animation
      // defined in the export stylesheet (per-edge duration inline).
      const nodes = w.nodes ?? [];
      const edges = w.edges ?? [];
      // Per-string solar graphs use the demo snapshot in a static
      // export (no live data here), same as the editor.
      const solarStrings = resolveSolarStrings(w, null, false);
      const cellW = doc.config.targetWidth
        ? Math.round(
            ((doc.config.targetWidth - (doc.config.columns - 1) * doc.config.gap) /
              doc.config.columns) *
              w.colSpan +
              (w.colSpan - 1) * doc.config.gap,
          )
        : w.colSpan * 90;
      const cellH =
        w.rowSpan * doc.config.rowHeight + (w.rowSpan - 1) * doc.config.gap;
      const layout = layoutPowerFlow(cellW, cellH, nodes, edges, t.value, t.sublabel, {
        flowWidthExtra: w.flowWidthExtra ?? 0,
        stringBars: Object.fromEntries(
          nodes
            .filter((n) => n.kind === 'solar')
            .map((n) => [n.id, solarStrings.visible.filter(Boolean).length]),
        ),
      });
      // One marker per edge, not per node: a node can feed two edges at
      // different widths (inverter → home and inverter → battery), and
      // the arrowhead scales with its own edge's line width.
      // `flowShowArrow: false` hides the arrowheads entirely
      // (default on) — a clean line with no marker.
      const showArrow = w.flowShowArrow !== false;
      const defs = showArrow
        ? layout.edges
            .map((laid) => {
              const fromNode = nodes.find((n) => n.id === laid.edge.from);
              const kc = resolveColor(
                theme,
                POWER_FLOW_KIND_COLORS[fromNode?.kind ?? 'solar'],
              );
              const size = flowArrowSize(laid.width);
              return `<marker id="pf-arrow-${w.id}-${laid.edge.from}-${laid.edge.to}" viewBox="0 0 14 14" refX="11" refY="7" markerWidth="${size}" markerHeight="${size}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 0 L 14 7 L 0 14 z" fill="${kc}"/></marker>`;
            })
            .join('')
        : '';
      const edgesSvg = layout.edges
        .map((laid) => {
          const fromNode = nodes.find((n) => n.id === laid.edge.from);
          const ec = resolveColor(
            theme,
            fromNode ? POWER_FLOW_KIND_COLORS[fromNode.kind] : 'primary',
          );
          const ac = resolveColor(
            theme,
            fromNode ? POWER_FLOW_KIND_ALT_COLORS[fromNode.kind] : 'highlight',
          );
          const animate = w.animated && laid.edge.animated !== false && laid.duration != null;
          const alternate = w.flowAlternateColors !== false;
          // The dash pattern scales with the edge width
          // (flowDashPattern) and animates with SMIL, like the canvas
          // renderer: the old CSS class ran a fixed -12 keyframes
          // offset, which cannot carry a per-edge period.
          const dash = flowDashPattern(laid.width);
          const dashSmil =
            laid.duration != null
              ? `<animate attributeName="stroke-dashoffset" from="0" to="-${dash.period}" dur="${laid.duration}s" repeatCount="indefinite"/>`
              : '';
          const base = `<path d="${laid.d}" fill="none" stroke="${ec}" stroke-width="${laid.width}" stroke-linejoin="round" stroke-linecap="round"${animate && !alternate ? ` stroke-dasharray="${dash.dash} ${dash.gap}"` : ''}${showArrow ? ` marker-end="url(#pf-arrow-${w.id}-${laid.edge.from}-${laid.edge.to})"` : ''}>${animate && !alternate ? dashSmil : ''}</path>`;
          const overlay =
            animate && alternate
              ? `<path d="${laid.d}" fill="none" stroke="${ac}" stroke-width="${laid.width}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash.dash} ${dash.gap}">${dashSmil}</path>`
              : '';
          return `<g opacity="${laid.idle ? 0.35 : 1}">${base}${overlay}</g>`;
        })
        .join('');
      // Edge labels render after the nodes, so a label near a node box
      // stays readable (same order as the canvas renderer).
      const edgeLabelsSvg = layout.edges
        .filter((laid) => laid.edge.label)
        .map(
          (laid) =>
            `<text x="${laid.labelX}" y="${laid.labelY}" text-anchor="${laid.labelAnchor}" fill="${theme.textOnDark}" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace" letter-spacing="1" stroke="${theme.background}" stroke-width="3" paint-order="stroke">${escapeHtml(laid.edge.label!)}</text>`,
        )
        .join('');
      const nodesSvg = layout.nodes
        .map(({ node, x0, y0, boxW, boxH }) => {
          const kc = resolveColor(theme, POWER_FLOW_KIND_COLORS[node.kind]);
          const fault = node.state === 'fault';
          const border = fault ? resolveColor(theme, 'alert') : kc;
          const headerH = 24;
          const isInverter = node.kind === 'inverter';
          const spec = isInverter
            ? inverterSpecForModel(node.model ?? node.sublabel)
            : null;
          const specLines = spec ? inverterSpecLines(spec) : [];
          const contentY = y0 + headerH + (isInverter ? POWER_FLOW_INVERTER_ICON_H + 6 : 0);
          const valueY = contentY + t.value * 0.95;
          const secondary = formatSecondary(node.secondaryValue, node.secondaryUnit);
          const afterValueY = valueY + t.sublabel * 1.5;
          const secondaryY = secondary ? afterValueY : null;
          const afterSecondaryY =
            secondaryY != null ? secondaryY + t.sublabel * 1.5 : afterValueY;
          const stateLine = fitStateLine(node.sublabel, node.state, boxW - 16, Math.max(9, t.sublabel - 2));
          const iconSvg = isInverter
            ? `<g transform="translate(${x0 + boxW / 2} ${y0 + headerH + 3})"><rect x="-22" y="0" width="44" height="26" rx="3" fill="#050507" stroke="${kc}" stroke-width="1.5"/><rect x="-8" y="4" width="16" height="7" rx="1" fill="${kc}" opacity="0.3" stroke="${kc}" stroke-width="0.75"/><circle cx="-15" cy="7.5" r="1.2" fill="${kc}"/><circle cx="15" cy="7.5" r="1.2" fill="${kc}"/><line x1="-16" y1="15" x2="16" y2="15" stroke="${kc}" stroke-width="1" opacity="0.5"/><line x1="-16" y1="18" x2="16" y2="18" stroke="${kc}" stroke-width="1" opacity="0.5"/><line x1="-16" y1="21" x2="16" y2="21" stroke="${kc}" stroke-width="1" opacity="0.5"/><rect x="-12" y="26" width="5" height="3" fill="${kc}" opacity="0.7"/><rect x="7" y="26" width="5" height="3" fill="${kc}" opacity="0.7"/></g>`
            : '';
          const specSvg = specLines
            .map(
              (line, i) =>
                `<text x="${x0 + boxW / 2}" y="${afterSecondaryY + i * t.sublabel * 1.5}" text-anchor="middle" fill="${theme.textOnDark}" font-size="${t.sublabel}" font-family="'JetBrains Mono',monospace">${escapeHtml(line)}</text>`,
            )
            .join('');
          const isSolar = node.kind === 'solar';
          const visibleStrings = isSolar
            ? solarStrings.values
                .map((v, i) => ({ index: i, value: v }))
                .filter((s) => solarStrings.visible[s.index])
            : [];
          const stringMax = Math.max(
            0,
            ...solarStrings.values.map((v, i) =>
              solarStrings.visible[i] && v != null ? v : 0,
            ),
          );
          const stringsSvg = visibleStrings
            .map(({ index: i, value: v }, rowIdx) => {
              const rowTop = afterSecondaryY + 4 + rowIdx * POWER_FLOW_STRING_BAR_H;
              const trackX = x0 + 34;
              const trackW = Math.max(0, boxW - 34 - 62);
              const fillW = stringMax > 0 && v != null ? (trackW * v) / stringMax : 0;
              return `<g><text x="${x0 + 8}" y="${rowTop + 10}" fill="${theme.textOnDark}" font-size="10" font-family="'JetBrains Mono',monospace">S${i + 1}</text><rect x="${trackX}" y="${rowTop + 3}" width="${trackW}" height="5" rx="2.5" fill="#ffffff" opacity="0.08"/>${fillW > 0 ? `<rect x="${trackX}" y="${rowTop + 3}" width="${fillW}" height="5" rx="2.5" fill="${kc}"/>` : ''}<text x="${x0 + boxW - 8}" y="${rowTop + 10}" text-anchor="end" fill="${theme.textOnDark}" font-size="10" font-family="'JetBrains Mono',monospace">${v == null ? '—' : formatPower(v)}</text></g>`;
            })
            .join('');
          return `<g opacity="${node.state === 'idle' ? 0.7 : 1}"${bindingAttr(node.binding)}><rect x="${x0}" y="${y0}" width="${boxW}" height="${boxH}" rx="10" fill="#050507" stroke="${border}" stroke-width="2"/><rect x="${x0}" y="${y0}" width="${boxW}" height="${headerH}" rx="10" fill="${border}"/><rect x="${x0}" y="${y0 + headerH - 10}" width="${boxW}" height="10" fill="${border}"/><text x="${x0 + 8}" y="${y0 + headerH / 2 + t.label * 0.35}" fill="${theme.textOnBlock}" font-size="${t.label}" font-weight="700" font-family="Antonio,sans-serif" letter-spacing="1">${escapeHtml(truncateText(node.label, boxW - 16, t.label))}</text>${iconSvg}<text x="${x0 + boxW / 2}" y="${valueY}" text-anchor="middle" fill="${fault ? resolveColor(theme, 'alert') : kc}" font-size="${t.value}" font-weight="700" font-family="Antonio,sans-serif">${formatPower(node.value)}</text>${secondary && secondaryY != null ? `<text x="${x0 + boxW / 2}" y="${secondaryY}" text-anchor="middle" fill="${theme.textOnDark}" font-size="${t.sublabel}" font-family="'JetBrains Mono',monospace">${escapeHtml(secondary)}</text>` : ''}${specSvg}${stringsSvg}<text x="${x0 + boxW / 2}" y="${y0 + boxH - 8}" text-anchor="middle" fill="${fault ? resolveColor(theme, 'alert') : theme.textOnDark}" font-size="${Math.max(9, t.sublabel - 2)}" font-family="Antonio,sans-serif" letter-spacing="1.5">${escapeHtml(stateLine)}</text></g>`;
        })
        .join('');
      return `    <div class="lcars-power-flow" style="${posStyle}">
      <svg width="${cellW}" height="${cellH}" viewBox="0 0 ${cellW} ${cellH}"><defs>${defs}</defs>${edgesSvg}${nodesSvg}${edgeLabelsSvg}</svg>
    </div>`;
    }

    case 'power-node': {
      // Generic power node (mini-plan Phase 1): a static snapshot of the
      // node box — same content as the canvas renderer (header, big
      // value, secondary, one spec per line, string bars, state line).
      // Live bindings ride on the root as data-binding attributes.
      const fault = (w.powerNodeState ?? 'active') === 'fault';
      const border = fault ? resolveColor(theme, 'alert') : color;
      const showIcon = w.powerNodeShowIcon !== false && w.powerNodeRole === 'converter';
      const specLines = powerNodeSpecLines(w);
      const secondary = formatSecondary(w.powerNodeSecondaryValue, w.powerNodeSecondaryUnit);
      const showSecondary = w.powerNodeShowSecondary !== false && secondary !== '';
      // Per-string solar graphs use the demo snapshot in a static
      // export (no live data here), same as the power-flow export.
      const solarStrings = resolveSolarStrings(w, null, false);
      const showStrings = w.powerNodeKind === 'solar' && w.powerNodeShowStrings !== false;
      const visibleStrings = showStrings
        ? solarStrings.values
            .map((v, i) => ({ index: i, value: v }))
            .filter((s) => solarStrings.visible[s.index])
        : [];
      const stringMax = Math.max(
        0,
        ...solarStrings.values.map((v, i) => (solarStrings.visible[i] && v != null ? v : 0)),
      );
      const graphRows = w.powerNodeShowGraph === true ? (w.bars ?? []) : [];
      const graphMax = Math.max(0, ...graphRows.map((b) => b.value));
      const showState = w.powerNodeShowState !== false;
      const cellW = doc.config.targetWidth
        ? Math.round(
            ((doc.config.targetWidth - (doc.config.columns - 1) * doc.config.gap) /
              doc.config.columns) *
              w.colSpan +
              (w.colSpan - 1) * doc.config.gap,
          )
        : w.colSpan * 90;
      const stateLine = fitStateLine(
        w.sublabel,
        w.powerNodeState ?? 'active',
        Math.max(40, cellW - 16),
        Math.max(9, t.sublabel - 2),
      );
      const iconSvg = showIcon
        ? `<svg width="44" height="30" viewBox="0 0 44 30" style="display:block;margin:0 auto 6px;"><rect x="0" y="0" width="44" height="26" rx="3" fill="#050507" stroke="${color}" stroke-width="1.5"/><rect x="14" y="4" width="16" height="7" rx="1" fill="${color}" opacity="0.3" stroke="${color}" stroke-width="0.75"/><circle cx="7" cy="7.5" r="1.2" fill="${color}"/><circle cx="37" cy="7.5" r="1.2" fill="${color}"/><line x1="6" y1="15" x2="38" y2="15" stroke="${color}" stroke-width="1" opacity="0.5"/><line x1="6" y1="18" x2="38" y2="18" stroke="${color}" stroke-width="1" opacity="0.5"/><line x1="6" y1="21" x2="38" y2="21" stroke="${color}" stroke-width="1" opacity="0.5"/><rect x="10" y="26" width="5" height="3" fill="${color}" opacity="0.7"/><rect x="29" y="26" width="5" height="3" fill="${color}" opacity="0.7"/></svg>`
        : '';
      const stringsHtml = visibleStrings
        .map(({ index: i, value: v }) => {
          const fillPct = stringMax > 0 && v != null ? (v / stringMax) * 100 : 0;
          return `<div style="display:flex;align-items:center;gap:8px;width:100%;height:13px;"><span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${theme.textOnDark};width:20px;flex-shrink:0;">S${i + 1}</span><div style="flex:1;height:5px;border-radius:9999px;background:rgba(255,255,255,0.08);overflow:hidden;">${fillPct > 0 ? `<div style="height:100%;width:${fillPct}%;background:${color};border-radius:9999px;"></div>` : ''}</div><span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${theme.textOnDark};width:52px;flex-shrink:0;text-align:right;">${v == null ? '—' : formatPower(v)}</span></div>`;
        })
        .join('');
      const graphHtml = graphRows
        .map((bar) => {
          const fillPct = graphMax > 0 ? (bar.value / graphMax) * 100 : 0;
          return `<div style="display:flex;align-items:center;gap:8px;width:100%;height:13px;"><span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${theme.textOnDark};width:44px;flex-shrink:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${escapeHtml(bar.label)}</span><div style="flex:1;height:5px;border-radius:9999px;background:rgba(255,255,255,0.08);overflow:hidden;">${fillPct > 0 ? `<div style="height:100%;width:${fillPct}%;background:${resolveColor(theme, bar.color)};border-radius:9999px;"></div>` : ''}</div><span style="font-family:'JetBrains Mono',monospace;font-size:10px;color:${theme.textOnDark};width:40px;flex-shrink:0;text-align:right;">${Number.isInteger(bar.value) ? String(bar.value) : bar.value.toFixed(1)}</span></div>`;
        })
        .join('');
      return `    <div class="lcars-power-node"${bindingAttr(w.binding)} style="${posStyle}border:2px solid ${border};border-radius:10px;background:#050507;overflow:hidden;display:flex;flex-direction:column;opacity:${w.powerNodeState === 'idle' ? 0.7 : 1};">
      <div style="background:${border};color:${theme.textOnBlock};height:24px;display:flex;align-items:center;padding:0 8px;font-family:Antonio,sans-serif;font-weight:700;${typoCss(t, t.label)}">${escapeHtml(truncateText(w.label, Math.max(40, cellW - 16), t.label))}</div>
      <div style="flex:1;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:0 8px;">
        ${iconSvg}
        <div style="color:${fault ? resolveColor(theme, 'alert') : color};font-family:Antonio,sans-serif;font-weight:700;font-size:${t.value}px;line-height:${Math.round(t.value * 1.15)}px;">${formatPower(w.value ?? 0)}</div>
        ${showSecondary ? `<div style="color:${theme.textOnDark};font-family:'JetBrains Mono',monospace;font-size:${t.sublabel}px;line-height:${t.sublabel * 1.5}px;">${escapeHtml(secondary)}</div>` : ''}
        ${specLines.map((line) => `<div style="color:${theme.textOnDark};font-family:'JetBrains Mono',monospace;font-size:${t.sublabel}px;line-height:${t.sublabel * 1.5}px;">${escapeHtml(line)}</div>`).join('')}
        ${stringsHtml}
        ${graphHtml}
      </div>
      ${showState ? `<div style="color:${fault ? resolveColor(theme, 'alert') : theme.textOnDark};font-family:Antonio,sans-serif;font-size:${Math.max(9, t.sublabel - 2)}px;line-height:${t.sublabel * 1.5}px;letter-spacing:1.5px;text-align:center;padding-bottom:8px;">${escapeHtml(stateLine)}</div>` : ''}
    </div>`;
    }

    case 'dpad': {
      // D-pad (borrowed from LCARdS — see src/utils/dpad.ts): a static
      // snapshot of the pad — the nine segment paths with their demo
      // fills, the decorative lines, and the segment labels. Each
      // segment's live binding rides on its path as a data-binding
      // attribute, like the power-flow nodes'.
      const segments = resolveDpadSegments(w.dpadSegments);
      const rect = exportWidgetRect(w, doc);
      const cellW = rect.x1 - rect.x0;
      const cellH = rect.y1 - rect.y0;
      const captionH = w.label ? Math.round(t.sublabel * 1.6) + 4 : 0;
      const svgPx = dpadSvgPx(cellW, cellH, captionH);
      const showLabels = w.dpadShowLabels !== false;
      const rendered = segments.map((seg) => ({
        id: seg.id,
        fill: seg.active
          ? resolveColor(theme, seg.color ?? w.color)
          : resolveColor(theme, seg.inactiveColor ?? 'muted'),
        label: seg.label,
        fontUnits: dpadLabelFontUnits(seg.label, seg.id, t.label, svgPx),
        opacity: 1,
        bindingAttr: bindingAttr(seg.binding),
      }));
      return `    <div class="lcars-dpad" style="${posStyle}display:flex;flex-direction:column;align-items:center;justify-content:center;">
      <svg width="${svgPx}" height="${svgPx}" viewBox="0 0 ${DPAD_VIEWBOX} ${DPAD_VIEWBOX}" role="img" aria-label="${escapeHtml(w.label || 'D-pad')}">${dpadSvgInner(rendered, { showLabels, textOnBlock: theme.textOnBlock, background: theme.background })}</svg>
      ${w.label ? `<div style="color:${color};font-family:Antonio,sans-serif;font-weight:700;${typoCss(t, t.sublabel)}">${escapeHtml(w.label)}</div>` : ''}
    </div>`;
    }

    case 'alert-symbol': {
      // Alert symbol (borrowed from LCARdS — see src/utils/alertSymbol.ts):
      // the shield path + 12 bars + two cavity texts, with the sweep
      // keyframes in the export style block so the animation runs in
      // the standalone page exactly as on the canvas.
      const condition = w.alertCondition ?? 'red';
      const preset = ALERT_CONDITION_PRESETS[condition];
      const trail = alertTrailColor(condition, theme);
      const rect = exportWidgetRect(w, doc);
      const cellW = rect.x1 - rect.x0;
      const cellH = rect.y1 - rect.y0;
      const captionH = w.label ? Math.round(t.sublabel * 1.6) + 4 : 0;
      const cycleMs = alertCycleMs(w.alertSpeed);
      const animated = w.animated !== false;
      const alertText = w.alertText ?? preset.alertText;
      const subText = w.subText ?? preset.subText;
      if ((w.alertDisplay ?? 'symbol') === 'band') {
        // Band display (borrowed from LCARdS — see
        // src/utils/alertBand.ts): dashes across the cell with the
        // emblem nested in the middle, same keyframes as the canvas.
        const { width: emblemW, height: emblemH } = bandEmblemSize(
          cellW,
          cellH,
          captionH,
        );
        const layout = bandLayout(cellW, emblemW);
        const rowH = cellH - captionH;
        // One grid row tall (the layout's rowHeight), clamped to the
        // drawing area when the widget carries a caption — same rule
        // as the canvas renderer.
        const dashH = bandDashHeightForWidget(doc.config.rowHeight, rowH);
        const dashY = (rowH - dashH) / 2;
        // `crawl` keeps every dash at a fixed height — no --band-grow
        // at all — while `sweep` flashes AND swells. Unset = sweep.
        // The grow is capped so the swollen dash still fits the band
        // widget.
        const isCrawl = alertBandStyle(w.alertBandStyle) === 'crawl';
        const grow = bandEffectiveGrow(w.alertBandGrow, dashH, rowH);
        const dashes = layout.dashes
          .map(
            (d) =>
              `<rect x="${d.x}" y="${dashY}" width="${ALERT_BAND_DASH_W}" height="${dashH}" fill="${trail}"${animated ? ` class="${isCrawl ? 'lcars-alert-band-crawl' : 'lcars-alert-band-dash'}" style="--band-trail:${trail};--band-cycle:${cycleMs}ms;--band-delay:${bandDashDelayMs(d.indexFromEmblem, layout.dashesPerSide, cycleMs)}ms;${isCrawl ? '' : `--band-grow:${grow};`}"` : ''}/>`,
          )
          .join('');
        const inner = alertSvgInner({
          trail,
          lead: preset.lead,
          cycleMs,
          animated,
          alertText,
          subText,
          alertFontUnits: alertTextFontUnits(alertText, 'alertLine', t.label, emblemW),
          subFontUnits: alertTextFontUnits(subText, 'subLine', t.sublabel, emblemW),
        });
        return `    <div class="lcars-alert-symbol" style="${posStyle}display:flex;flex-direction:column;align-items:center;justify-content:center;">
      <svg width="${cellW}" height="${rowH}" viewBox="0 0 ${cellW} ${rowH}" role="img" aria-label="${escapeHtml(w.label || 'Alert band')}">${dashes}<svg x="${layout.emblemX}" y="0" width="${emblemW}" height="${emblemH}" viewBox="0 0 ${ALERT_VIEWBOX_W} ${ALERT_VIEWBOX_H}">${inner}</svg></svg>
      ${w.label ? `<div style="color:${color};font-family:Antonio,sans-serif;font-weight:700;${typoCss(t, t.sublabel)}">${escapeHtml(w.label)}</div>` : ''}
    </div>`;
      }
      const { width: svgW, height: svgH } = alertSvgSize(cellW, cellH, captionH);
      const inner = alertSvgInner({
        trail,
        lead: preset.lead,
        cycleMs,
        animated,
        alertText,
        subText,
        alertFontUnits: alertTextFontUnits(alertText, 'alertLine', t.label, svgW),
        subFontUnits: alertTextFontUnits(subText, 'subLine', t.sublabel, svgW),
      });
      return `    <div class="lcars-alert-symbol" style="${posStyle}display:flex;flex-direction:column;align-items:center;justify-content:center;">
      <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${ALERT_VIEWBOX_W} ${ALERT_VIEWBOX_H}" role="img" aria-label="${escapeHtml(w.label || 'Alert symbol')}">${inner}</svg>
      ${w.label ? `<div style="color:${color};font-family:Antonio,sans-serif;font-weight:700;${typoCss(t, t.sublabel)}">${escapeHtml(w.label)}</div>` : ''}
    </div>`;
    }

    case 'flow-line': {
      // Flow line (mini-plan Phase 2): same route math as the canvas
      // overlay, rendered as an absolutely positioned SVG spanning the
      // two endpoint boxes (the export grid is position: relative).
      // Static export — no live data, so the source's static value
      // drives width/speed. A dangling line is a comment, never a
      // silent drop and never a crash.
      const { valid, issues } = flowLineReferencesValid(w, doc.widgets);
      if (!valid) {
        return `    <!-- flow-line ${w.id}: dangling — ${issues.join('; ')} -->`;
      }
      const from = doc.widgets.find((cand) => cand.id === w.flowLineFrom)!;
      const to = doc.widgets.find((cand) => cand.id === w.flowLineTo)!;
      const fromBox = exportWidgetRect(from, doc);
      const toBox = exportWidgetRect(to, doc);
      const watts = flowLineWatts(w, doc.widgets);
      const labelText = flowLineLabelText(w, watts, flowLineSourceState(w, doc.widgets), {
        hasPower: flowLineSourceHasPower(w, doc.widgets),
        stale: false,
      });
      const laid = layoutFlowLine(
        fromBox,
        toBox,
        w.flowLineFromFace ?? 'right',
        w.flowLineToFace ?? 'left',
        labelText,
        Math.max(9, t.sublabel),
      );
      const colors = flowLineColors(w, doc.widgets);
      const baseColor = resolveColor(theme, colors.base);
      const altColor = resolveColor(theme, colors.alt);
      const width = flowLineWidth(w, watts);
      const arrowSize = flowArrowSize(width);
      // `flowLineShowArrow: false` hides the arrowhead entirely
      // (default on) — a clean line with no marker.
      const showArrow = w.flowLineShowArrow !== false;
      const duration = flowLineDuration(w, watts);
      const idle = watts < 50;
      const animate = w.animated !== false && duration != null;
      const alternate = w.flowLineAlternateColors !== false;
      // The dash pattern scales with the line width (flowDashPattern)
      // and animates with SMIL, like the canvas renderer: the old CSS
      // class ran a fixed -12 keyframes offset, which cannot carry a
      // per-line period.
      const dash = flowDashPattern(width);
      const dashSmil =
        duration != null
          ? `<animate attributeName="stroke-dashoffset" from="0" to="-${dash.period}" dur="${duration}s" repeatCount="indefinite"/>`
          : '';
      // The label can sit a little outside the endpoint boxes (above a
      // horizontal leg), so the SVG gets a margin around both boxes.
      const margin = 24;
      const minX = Math.floor(Math.min(fromBox.x0, toBox.x0) - margin);
      const minY = Math.floor(Math.min(fromBox.y0, toBox.y0) - margin);
      const maxX = Math.ceil(Math.max(fromBox.x1, toBox.x1) + margin);
      const maxY = Math.ceil(Math.max(fromBox.y1, toBox.y1) + margin);
      const svgW = maxX - minX;
      const svgH = maxY - minY;
      const base = `<path d="${laid.d}" fill="none" stroke="${baseColor}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round"${animate && !alternate ? ` stroke-dasharray="${dash.dash} ${dash.gap}"` : ''}${showArrow ? ` marker-end="url(#fl-arrow-${w.id})"` : ''}>${animate && !alternate ? dashSmil : ''}</path>`;
      const overlay =
        animate && alternate
          ? `<path d="${laid.d}" fill="none" stroke="${altColor}" stroke-width="${width}" stroke-linejoin="round" stroke-linecap="round" stroke-dasharray="${dash.dash} ${dash.gap}">${dashSmil}</path>`
          : '';
      const labelSvg = labelText
        ? `<text x="${laid.labelX}" y="${laid.labelY}" text-anchor="${laid.labelAnchor}" fill="${theme.textOnDark}" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace" letter-spacing="1" stroke="${theme.background}" stroke-width="3" paint-order="stroke">${escapeHtml(labelText)}</text>`
        : '';
      const markerDef = showArrow
        ? `<marker id="fl-arrow-${w.id}" viewBox="0 0 14 14" refX="11" refY="7" markerWidth="${arrowSize}" markerHeight="${arrowSize}" markerUnits="userSpaceOnUse" orient="auto-start-reverse"><path d="M 0 0 L 14 7 L 0 14 z" fill="${baseColor}"/></marker>`
        : '';
      return `    <div class="lcars-flow-line" style="position:absolute;left:${minX}px;top:${minY}px;width:${svgW}px;height:${svgH}px;pointer-events:none;">
      <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}"><defs>${markerDef}</defs><g transform="translate(${-minX} ${-minY})" opacity="${idle ? 0.35 : 1}">${base}${overlay}${labelSvg}</g></svg>
    </div>`;
    }

    case 'group': {
      // Group wrapper (mini-plan Phase 3): a dashed frame with a label
      // tab, at the derived frame rect (posStyle already uses it). The
      // children render as their own grid items above this frame, the
      // same as on the canvas. A dangling child is a comment, never a
      // silent drop and never a crash.
      // The frame is an editing aid: the standalone export only
      // renders it when the group opts in (showFrameInPreview,
      // default off). Returning '' is safe — withSubGridAttr leaves
      // an empty string alone, and the children still export.
      if (!w.showFrameInPreview) return '';
      const children = groupChildren(w, doc.widgets);
      const missing = (w.groupChildren ?? []).filter(
        (id) => !doc.widgets.some((cand) => cand.id === id),
      );
      return `    <div class="lcars-group" style="${posStyle}position:relative;border:2px dashed ${color};border-radius:10px;">
      <div style="position:absolute;top:-11px;left:12px;background:${theme.background};color:${color};border:1px solid ${color};border-radius:4px;padding:0 8px;font-family:Antonio,sans-serif;font-weight:700;font-size:${t.label}px;letter-spacing:1px;white-space:nowrap;">${escapeHtml(w.label || 'GROUP')}${children.length > 0 ? ` · ${children.length}` : ' · EMPTY'}</div>${missing.length > 0 ? `
      <!-- group ${w.id}: ${missing.length} missing child(ren): ${missing.join(', ')} -->` : ''}
    </div>`;
    }

    case 'hero-readout': {
      return `    <div class="lcars-panel"${bindingAttr(w.binding)} style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-hero-val" style="color:${secColor};${typoCss(t, t.value)}">${w.value ?? 0}<span>${escapeHtml(w.unit ?? '')}</span></div>
        ${w.sublabel ? `<div class="lcars-readout-sub" style="${typoCss(t, t.sublabel)}">${escapeHtml(w.sublabel)}</div>` : ''}
      </div>
    </div>`;
    }

    case 'status-strip': {
      const itemsHtml = (w.stripItems ?? [])
        .slice(0, 4)
        .map((item) => {
          const ic = resolveColor(theme, item.color);
          return `        <div class="lcars-strip-item"${bindingAttr(item.binding)}>
          <span class="lcars-status-pill" style="background:${ic};"></span>
          <span class="lcars-strip-label" style="${typoCss(t, t.sublabel)}">${escapeHtml(item.label)}</span>
          <span class="lcars-strip-val" style="color:${ic};${typoCss(t, t.value)}">${escapeHtml(item.value)}</span>
        </div>`;
        })
        .join('\n');
      const clockHtml = w.showClock
        ? `        <div class="lcars-strip-item"><span class="lcars-clock-time" style="color:${color};${typoCss(t, t.value)}">--:--:--</span></div>`
        : '';
      return `    <div class="lcars-status-strip" style="${posStyle}border-color:${color};">
${itemsHtml}
${clockHtml}
    </div>`;
    }

    case 'line-chart': {
      // Line / Area Chart (Phase 7, §3.5): same layout math as the
      // canvas renderer (src/utils/lineChart.ts), sized for the
      // preset-derived cell. A static export has no live data, so it
      // plots each series' demo history — same as the editor.
      const chartSeries = (w.chartSeries ?? []).slice(0, 4);
      const timeRange = w.chartTimeRange ?? '24h';
      const showArea = w.chartShowArea !== false;
      const showMinMax = w.chartShowMinMax !== false;
      const cellW = doc.config.targetWidth
        ? Math.round(
            ((doc.config.targetWidth - (doc.config.columns - 1) * doc.config.gap) /
              doc.config.columns) *
              w.colSpan +
              (w.colSpan - 1) * doc.config.gap,
          )
        : w.colSpan * 90;
      const cellH =
        w.rowSpan * doc.config.rowHeight + (w.rowSpan - 1) * doc.config.gap;
      // Header + legend rows sit above the SVG inside the panel.
      const svgW = Math.max(60, cellW - 4);
      const svgH = Math.max(60, cellH - 58);
      const plotted = chartSeries.map((s, i) => {
        const values = lineChartSeriesValues(s, i);
        return { series: s, values, stats: lineChartStats(values) };
      });
      const domain = lineChartDomain(plotted.map((p) => p.values));
      const ticks = lineChartTicks(timeRange);
      const pad = LINE_CHART_PLOT_PAD;
      const gridSvg = [domain.min, (domain.min + domain.max) / 2, domain.max]
        .map((v) => {
          const y = lineChartValueY(v, svgH, domain);
          return `<line x1="${pad.left}" x2="${svgW - pad.right}" y1="${y}" y2="${y}" stroke="#ffffff" stroke-opacity="0.08" stroke-width="1"/>`;
        })
        .join('');
      const yLabelsSvg = showMinMax
        ? `<text x="${pad.left - 4}" y="${lineChartValueY(domain.max, svgH, domain) + 3.5}" text-anchor="end" fill="#888" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace">${formatChartValue(domain.max)}</text><text x="${pad.left - 4}" y="${lineChartValueY(domain.min, svgH, domain) + 3.5}" text-anchor="end" fill="#888" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace">${formatChartValue(domain.min)}</text>`
        : '';
      const xLabelsSvg = `<text x="${pad.left}" y="${svgH - 6}" fill="#888" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace">${ticks.start}</text><text x="${svgW / 2}" y="${svgH - 6}" text-anchor="middle" fill="#888" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace">${ticks.mid}</text><text x="${svgW - pad.right}" y="${svgH - 6}" text-anchor="end" fill="#888" font-size="${Math.max(9, t.sublabel)}" font-family="'JetBrains Mono',monospace">${ticks.end}</text>`;
      const seriesSvg = plotted
        .map(({ series: s, values }) => {
          const geom = lineChartGeometry(values, svgW, svgH, domain);
          const sc = resolveColor(theme, s.color);
          const last = geom.points[geom.points.length - 1];
          return `<g>${showArea && geom.area ? `<path d="${geom.area}" fill="${sc}" fill-opacity="0.15"/>` : ''}${geom.line ? `<polyline points="${geom.line}" fill="none" stroke="${sc}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/>` : ''}${last ? `<circle cx="${last.x}" cy="${last.y}" r="3" fill="${sc}"/>` : ''}</g>`;
        })
        .join('');
      const legendHtml = plotted
        .map(({ series: s, stats }) => {
          const sc = resolveColor(theme, s.color);
          return `        <span class="lcars-chart-legend-item"${bindingAttr(s.binding)}><span class="lcars-chart-chip" style="background:${sc};"></span><span style="${typoCss(t, t.sublabel)}">${escapeHtml(s.label)}</span><span class="lcars-chart-val" style="color:${sc};${typoCss(t, t.value)}">${formatChartLegendValue(stats.last, s.binding)}</span></span>`;
        })
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}<span style="float:right;font-family:'JetBrains Mono',monospace;">${LINE_CHART_TIME_RANGES[timeRange].label}</span></div>
      <div class="lcars-chart-legend">\n${legendHtml}\n      </div>
      <svg width="${svgW}" height="${svgH}" viewBox="0 0 ${svgW} ${svgH}">${gridSvg}${yLabelsSvg}${xLabelsSvg}${seriesSvg}</svg>
    </div>`;
    }

    default:
      return null;
  }
}
