import { resolveColor, resolveTheme } from '../data/themes';
import { LcarsWidget, LayoutDocument, WidgetBinding } from '../types/lcars';
import { starfleetEmblemUrl } from './assets';
import {
  buildElbowPaths,
  elbowBarSide,
  elbowIsDiagonalCap,
  elbowPillarSide,
  elbowSupportsSegmented,
  exportElbowCellSize,
  resolveElbowRadii,
} from './elbowGeometry';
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
  type FlowLineBox,
} from './powerFlow';
import { describeSubGridOffset } from './grid';
import { groupChildren, groupFrameRect } from './groups';
import {
  DPAD_VIEWBOX,
  dpadLabelFontUnits,
  dpadSvgInner,
  dpadSvgPx,
  resolveDpadSegments,
} from './dpad';
import {
  ALERT_CONDITION_PRESETS,
  ALERT_VIEWBOX_H,
  ALERT_VIEWBOX_W,
  alertCycleMs,
  alertSvgInner,
  alertSvgSize,
  alertTextFontUnits,
  alertTrailColor,
} from './alertSymbol';
import {
  ALERT_BAND_DASH_W,
  alertBandStyle,
  bandDashDelayMs,
  bandDashHeightForWidget,
  bandEffectiveGrow,
  bandEmblemSize,
  bandLayout,
} from './alertBand';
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
} from './lineChart';
import {
  ResolvedTypography,
  resolveTypography,
  zoneFillFontSize,
} from './typography';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** `data-binding` attribute for a bound widget/node/item (Phase 6,
 *  §5.2): the structured binding as JSON, HTML-escaped. Absent when
 *  unbound. Lets downstream tooling — or a live-preview loader — find
 *  which field feeds each value. */
function bindingAttr(binding: WidgetBinding | undefined): string {
  if (!binding) return '';
  return ` data-binding="${escapeHtml(JSON.stringify(binding))}"`;
}

/**
 * Sub-grid annotation for the HTML export. The export grid is fluid, so
 * a fractional widget renders at its whole-cell rect; its eighth offsets
 * ride along as a data attribute instead of being silently dropped.
 * The first `>` in the rendered string ends the opening tag (attribute
 * values are escapeHtml'd, so no raw `>` hides inside one).
 */
function withSubGridAttr(html: string, w: LcarsWidget): string {
  const desc = describeSubGridOffset(w);
  if (!desc || html.trimStart().startsWith('<!--')) return html;
  return html.replace(/>/, ` data-sub-grid="${desc}">`);
}

/** Inline typography CSS for an exported text element. */
function typoCss(t: ResolvedTypography, size: number): string {
  let s = `font-size:${size}px;`;
  if (t.lineHeight != null) s += `line-height:${t.lineHeight};`;
  if (t.fontWeight != null) s += `font-weight:${t.fontWeight};`;
  if (t.letterSpacing != null) s += `letter-spacing:${t.letterSpacing}px;`;
  return s;
}

/**
 * Pixel box of a widget in the export grid. Same convention as the
 * power-flow export: the preset-derived cell width when targetWidth is
 * set, else 90 px per column. Sub-grid eighths shift/extend the box
 * the same way the canvas does.
 */
function exportWidgetRect(w: LcarsWidget, doc: LayoutDocument): FlowLineBox {
  const cellW = doc.config.targetWidth
    ? (doc.config.targetWidth - (doc.config.columns - 1) * doc.config.gap) /
      doc.config.columns
    : 90;
  const colStep = cellW + doc.config.gap;
  const rowStep = doc.config.rowHeight + doc.config.gap;
  const x0 = (w.col - 1) * colStep + ((w.colOff ?? 0) / 8) * colStep;
  const y0 = (w.row - 1) * rowStep + ((w.rowOff ?? 0) / 8) * rowStep;
  return {
    x0,
    y0,
    x1: x0 + w.colSpan * cellW + (w.colSpan - 1) * doc.config.gap + ((w.colSpanOff ?? 0) / 8) * colStep,
    y1: y0 + w.rowSpan * doc.config.rowHeight + (w.rowSpan - 1) * doc.config.gap + ((w.rowSpanOff ?? 0) / 8) * rowStep,
  };
}

function renderWidgetHtml(w: LcarsWidget, doc: LayoutDocument): string {
  const theme = resolveTheme(doc.config);
  const color = resolveColor(theme, w.color);
  const secColor = resolveColor(theme, w.secondaryColor ?? 'accent');
  // Group wrapper (mini-plan Phase 3): the frame is derived from the
  // children, so the export positions it where the canvas shows it —
  // not at the stored rect, which goes stale when a child moves.
  const frameRect =
    w.type === 'group' ? groupFrameRect(w, doc.widgets, doc.config) : null;
  const gw = frameRect ? { ...w, ...frameRect } : w;
  // Phase 4 (§4.3): padding is an inner inset, opacity a multiplier —
  // both ride on the positioned root element so canvas and export agree.
  const posStyle = `grid-column:${gw.col} / span ${gw.colSpan};grid-row:${gw.row} / span ${gw.rowSpan};padding:${w.padding ?? 0}px;opacity:${w.opacity ?? 1};`;
  const t = resolveTypography(w);
  // Zone-fill label size (bar/text-bar/heading): capitals fill
  // fontSizePercent% of the widget's pixel height in the export grid.
  const zoneHeightPx =
    w.rowSpan * doc.config.rowHeight + (w.rowSpan - 1) * doc.config.gap;
  const zoneLabelSize =
    w.fontSizePercent != null
      ? zoneFillFontSize(zoneHeightPx, w.fontSizePercent)
      : t.label;
  // The text-bar's label zone is its fixed 34px bar, not the widget height.
  const textBarLabelSize =
    w.fontSizePercent != null ? zoneFillFontSize(34, w.fontSizePercent) : t.label;

  switch (w.type) {
    case 'elbow': {
      // True two-arc elbow (Phase 2, §3.2): inline SVG at 1:1 px for the
      // preset-derived cell size, plus a resize helper (see the script in
      // exportToStandaloneHtml) that regenerates the paths if the cell
      // renders at a different size — arcs must stay circular, never
      // stretched into ellipses by a non-uniform viewBox.
      const variant = w.corner ?? 'top-left';
      const barH = Math.max(16, Math.min(64, w.elbowBarSize ?? 28));
      const pilW = Math.max(64, Math.min(220, w.elbowPillarSize ?? 124));
      const { width: cellW, height: cellH } = exportElbowCellSize(
        w.colSpan,
        w.rowSpan,
        doc.config.columns,
        doc.config.rowHeight,
        doc.config.gap,
        doc.config.targetWidth,
      );
      const paths = buildElbowPaths({
        variant,
        width: cellW,
        height: cellH,
        barH,
        pillarW: pilW,
        outerCurve: w.elbowOuterCurve,
        innerCurve: w.elbowInnerCurve,
        diagonalAngle: w.elbowDiagonalAngle,
        style: w.elbowStyle,
        gap: w.elbowGap,
      });
      const mirrorAttr = paths.mirror ? ` transform="${paths.mirror}"` : '';
      const innerSvg =
        paths.inner && paths.innerOffset
          ? `<g transform="translate(${paths.innerOffset.x} ${paths.innerOffset.y})"><path d="${paths.inner}" fill="${secColor}"/></g>`
          : '';
      const dataAttrs = `data-variant="${variant}" data-barh="${barH}" data-pilw="${pilW}" data-outer="${w.elbowOuterCurve ?? ''}" data-inner="${w.elbowInnerCurve ?? ''}" data-angle="${w.elbowDiagonalAngle ?? 45}" data-style="${w.elbowStyle ?? 'simple'}" data-gap="${w.elbowGap ?? 4}"`;
      const pillarSide = elbowPillarSide(variant);
      const isTop = elbowBarSide(variant) === 'top';
      const labelStyle = pillarSide
        ? `${isTop ? `top:${barH}px;bottom:0;` : `top:0;bottom:${barH}px;`}${
            pillarSide === 'left'
              ? `left:0;width:${pilW}px;justify-content:flex-end;`
              : `right:0;width:${pilW}px;justify-content:flex-start;`
          }${isTop ? 'align-items:flex-end;' : 'align-items:flex-start;'}padding:6px 10px;`
        : `${isTop ? 'top:0;' : 'bottom:0;'}left:0;right:0;height:${barH}px;justify-content:flex-end;align-items:center;padding:0 12px;`;

      return `    <div class="lcars-elbow" style="${posStyle}">
      <svg class="lcars-elbow-svg" ${dataAttrs} width="${cellW}" height="${cellH}" viewBox="0 0 ${cellW} ${cellH}"><g${mirrorAttr}><path d="${paths.outer}" fill="${color}"/>${innerSvg}</g></svg>
      <div class="lcars-elbow-label" style="${labelStyle}${typoCss(t, t.label)}">${escapeHtml(w.label)}</div>
    </div>`;
    }

    case 'bar': {
      const rad =
        w.capStyle === 'pill'
          ? 'border-radius:999px;'
          : w.capStyle === 'left'
          ? 'border-radius:999px 0 0 999px;'
          : w.capStyle === 'right'
          ? 'border-radius:0 999px 999px 0;'
          : 'border-radius:0;';
      return `    <div class="lcars-bar" style="${posStyle}">
      <div class="lcars-bar-fill" style="background:${color};${rad}"></div>
      <span class="lcars-bar-title" style="color:${color};${typoCss(t, zoneLabelSize)}">${escapeHtml(w.label)}</span>
      <div class="lcars-bar-cap" style="background:${secColor};${rad}"></div>
    </div>`;
    }

    case 'text-bar': {
      const align = w.align ?? 'right';
      const justify =
        align === 'left' ? 'flex-start' : align === 'center' ? 'center' : 'flex-end';
      return `    <div class="lcars-text-bar" style="${posStyle}background:${color};justify-content:${justify};">
      <span class="lcars-text-bar-label" style="color:${secColor};${typoCss(t, textBarLabelSize)}">${escapeHtml(w.label)}</span>
    </div>`;
    }

    case 'bar-panel': {
      const c3 = resolveColor(theme, 'highlight');
      const c4 = resolveColor(theme, 'secondary');
      const notch = w.notchPosition ?? 'top';
      return `    <div class="lcars-bar-panel" style="${posStyle}">
      <div class="bp-seg" style="flex:1.1;background:${color};border-radius:999px 0 0 999px;"></div>
      <div class="bp-seg" style="flex:0.8;background:${secColor};"></div>
      <div class="bp-seg" style="flex:1.4;background:${c3};"></div>
      <div class="bp-seg bp-notch-${notch}" style="flex:2.2;background:${c4};"></div>
      <div class="bp-seg" style="flex:0.9;background:${color};border-radius:0 999px 999px 0;"></div>
      ${w.label ? `<span class="bp-label" style="color:${color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>` : ''}
    </div>`;
    }

    case 'cap': {
      const rad =
        w.capStyle === 'pill'
          ? 'border-radius:999px;'
          : w.capStyle === 'left'
          ? 'border-radius:999px 0 0 999px;'
          : w.capStyle === 'right'
          ? 'border-radius:0 999px 999px 0;'
          : 'border-radius:0;';
      return `    <div class="lcars-cap" style="${posStyle}background:${color};${rad}${typoCss(t, t.label)}">${escapeHtml(w.label)}</div>`;
    }

    case 'button': {
      const rad =
        w.capStyle === 'pill'
          ? 'border-radius:999px;'
          : w.capStyle === 'left'
          ? 'border-radius:999px 0 0 999px;'
          : w.capStyle === 'right'
          ? 'border-radius:0 999px 999px 0;'
          : 'border-radius:0;';
      return `    <button type="button" class="lcars-btn" data-color="${color}" data-active-color="${secColor}" style="${posStyle}background:${
        w.active ? secColor : color
      };${rad}">
      <span class="code" style="${typoCss(t, t.sublabel)}">${escapeHtml(w.code ?? '')}</span>
      <span style="${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
    </button>`;
    }

    case 'flatside-button': {
      return `    <button type="button" class="lcars-flatside" data-color="${color}" data-active-color="${secColor}" style="${posStyle}">
      <span class="lcars-flatside-cap" style="background:${w.active ? secColor : color};"></span>
      <span class="lcars-flatside-body" style="background:${w.active ? secColor : color};">
        <span class="code" style="${typoCss(t, t.sublabel)}">${escapeHtml(w.code ?? '')}</span>
        <span style="${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
      </span>
    </button>`;
    }

    case 'button-group': {
      const isVert = (w.orientation ?? 'vertical') === 'vertical';
      const itemsHtml = (w.items ?? [])
        .map((item) => {
          const c = resolveColor(theme, item.color);
          return `      <button type="button" class="lcars-btn" style="background:${c};flex:1;">
        <span class="code" style="${typoCss(t, t.sublabel)}">${escapeHtml(item.code)}</span>
        <span style="${typoCss(t, t.label)}">${escapeHtml(item.label)}</span>
      </button>`;
        })
        .join('\n');
      return `    <div class="lcars-group" style="${posStyle}flex-direction:${isVert ? 'column' : 'row'};">\n${itemsHtml}\n    </div>`;
    }

    case 'keypad': {
      const footer = w.keypadFooterLabels ?? ['CLEAR', 'ENTER', 'LOCK'];
      const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '0'];
      const keysHtml = keys
        .map(
          (k) =>
            `          <button type="button" class="lcars-key" data-key="${k}" style="background:${color};">${k}</button>`
        )
        .join('\n');
      const footerHtml = footer
        .slice(0, 3)
        .map(
          (lbl, i) =>
            `          <button type="button" class="lcars-key lcars-key-cmd" data-cmd="${escapeHtml(
              lbl
            )}" style="background:${i === 1 ? secColor : resolveColor(theme, 'highlight')};">${escapeHtml(
              lbl
            )}</button>`
        )
        .join('\n');
      return `    <div class="lcars-panel lcars-keypad" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">
        <span style="${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
        <span class="lcars-keypad-readout" style="font-family:'JetBrains Mono',monospace;${typoCss(t, t.value)}">----</span>
      </div>
      <div class="lcars-keypad-wrap">
        <div class="lcars-keypad-rail" style="background:${secColor};"></div>
        <div class="lcars-keypad-grid">
${keysHtml}
        </div>
      </div>
      <div class="lcars-keypad-footer">
${footerHtml}
      </div>
    </div>`;
    }

    case 'slider': {
      const val = w.value ?? 50;
      const min = w.min ?? 0;
      const max = w.max ?? 100;
      const safeUnit = escapeHtml(w.unit ?? '%');
      return `    <div class="lcars-slider-box"${bindingAttr(w.binding)} style="${posStyle}border-color:${color};">
      <div class="lcars-slider-head">
        <span style="color:${color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
        <span class="lcars-slider-val" style="color:${secColor};${typoCss(t, t.value)}">${val}${safeUnit}</span>
      </div>
      <input type="range" min="${min}" max="${max}" value="${val}" style="accent-color:${color};" oninput="this.previousElementSibling.querySelector('.lcars-slider-val').textContent=this.value+'${safeUnit}'" />
    </div>`;
    }

    case 'toggle': {
      const active = Boolean(w.active);
      return `    <button type="button" class="lcars-toggle" data-on="${escapeHtml(
        w.onLabel ?? 'ONLINE'
      )}" data-off="${escapeHtml(w.offLabel ?? 'STANDBY')}" data-color="${color}" data-active-color="${secColor}" data-state="${
        active ? '1' : '0'
      }" style="${posStyle}border-color:${active ? secColor : color};">
      <span class="lcars-toggle-label" style="color:${active ? secColor : color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
      <span class="lcars-toggle-state" style="background:${active ? secColor : color};${typoCss(t, t.sublabel)}">${escapeHtml(
        active ? w.onLabel ?? 'ONLINE' : w.offLabel ?? 'STANDBY'
      )}</span>
    </button>`;
    }

    case 'accordion': {
      const itemsHtml = (w.accordionItems ?? [])
        .map(
          (item) => `        <div class="lcars-acc-item${item.open ? ' is-open' : ''}">
          <button type="button" class="lcars-acc-trigger" style="background:${color};">
            <span style="${typoCss(t, t.label)}">${escapeHtml(item.title)}</span>
            <span class="lcars-acc-chevron">${item.open ? '−' : '+'}</span>
          </button>
          <div class="lcars-acc-body" style="border-left-color:${secColor};${typoCss(t, t.sublabel)}">${escapeHtml(item.content)}</div>
        </div>`
        )
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-acc-list">\n${itemsHtml}\n      </div>
    </div>`;
    }

    case 'readout': {
      return `    <div class="lcars-panel"${bindingAttr(w.binding)} style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-readout-val" style="color:${secColor};${typoCss(t, t.value)}">${w.value ?? 0}<span>${escapeHtml(w.unit ?? '')}</span></div>
        <div class="lcars-readout-sub" style="${typoCss(t, t.sublabel)}">${escapeHtml(w.sublabel ?? w.entityId ?? '')}</div>
      </div>
    </div>`;
    }

    case 'bar-graph': {
      const barsHtml = (w.bars ?? [])
        .map((b) => {
          const bc = resolveColor(theme, b.color);
          return `        <div class="lcars-bar-col">
          <div class="lcars-bar-track"><div class="lcars-bar-val" style="height:${Math.min(
            100,
            Math.max(4, b.value)
          )}%;background:${bc};"></div></div>
          <span style="${typoCss(t, t.value)}">${escapeHtml(b.label)}</span>
        </div>`;
        })
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-graph-bars">\n${barsHtml}\n      </div>
    </div>`;
    }

    case 'gauge': {
      const gaugeBindingAttr = bindingAttr(w.binding);
      const pct = Math.min(
        100,
        Math.max(
          0,
          Math.round((((w.value ?? 50) - (w.min ?? 0)) / ((w.max ?? 100) - (w.min ?? 0) || 1)) * 100)
        )
      );
      return `    <div class="lcars-panel"${gaugeBindingAttr} style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-readout-val" style="color:${color};${typoCss(t, t.value)}">${w.value ?? 50}<span>${escapeHtml(w.unit ?? '%')}</span></div>
        <div style="width:80%;height:10px;background:#1a1a1a;border-radius:999px;overflow:hidden;margin-top:8px;">
          <div style="width:${pct}%;height:100%;background:${color};"></div>
        </div>
      </div>
    </div>`;
    }

    case 'status-list': {
      const rowsHtml = (w.statusItems ?? [])
        .map((item) => {
          const ic = resolveColor(theme, item.color);
          return `        <div class="lcars-status-row"${bindingAttr(item.binding)}>
          <span class="lcars-status-pill" style="background:${ic};"></span>
          <span class="lcars-status-name" style="${typoCss(t, t.label)}">${escapeHtml(item.label)}</span>
          <span class="lcars-status-val" style="color:${ic};${typoCss(t, t.value)}">${escapeHtml(item.value)}</span>
        </div>`;
        })
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-status-list">\n${rowsHtml}\n      </div>
    </div>`;
    }

    case 'bullet-list': {
      const itemsHtml = (w.bulletItems ?? [])
        .map((item) => {
          const ic = resolveColor(theme, item.color);
          return `        <li class="lcars-bullet-row">
          <span class="lcars-bullet-oval" style="background:${ic};"></span>
          <span style="${typoCss(t, t.value)}">${escapeHtml(item.text)}</span>
        </li>`;
        })
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <ul class="lcars-bullet-list">\n${itemsHtml}\n      </ul>
    </div>`;
    }

    case 'clock': {
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-clock-time" style="color:${color};${typoCss(t, t.value)}">--:--:--</div>
        <div class="lcars-readout-sub" style="color:${secColor};${typoCss(t, t.sublabel)}">STARDATE 79421.4</div>
      </div>
    </div>`;
    }

    case 'cascade': {
      if (w.cascadeBullets) {
        const rows = [
          { lbl: 'A1', nums: '47102  98412  00419  62811  14209' },
          { lbl: 'B4', nums: '11940  38472  71024  55209  80311' },
          { lbl: 'C7', nums: '63218  04912  91520  24718  39044' },
        ];
        const rowsHtml = rows
          .map(
            (r, idx) => `        <div class="lcars-cascade-row">
          <span class="lcars-cascade-pill" style="background:${idx % 2 === 0 ? color : secColor};">${r.lbl}</span>
          <span style="color:${idx % 2 === 0 ? secColor : color};">${r.nums}</span>
        </div>`
          )
          .join('\n');
        return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-cascade lcars-cascade-bullets">\n${rowsHtml}\n      </div>
    </div>`;
      }
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-cascade" style="color:${secColor};${typoCss(t, t.value)}">47102 &nbsp; 98412 &nbsp; 00419 &nbsp; 62811<br/>11940 &nbsp; 38472 &nbsp; 71024 &nbsp; 55209</div>
    </div>`;
    }

    case 'schematic': {
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div style="color:${secColor};letter-spacing:0.12em;${typoCss(t, t.value)}">${escapeHtml(w.sublabel ?? 'SYSTEM SCHEMATIC')}</div>
      </div>
    </div>`;
    }

    case 'image-frame': {
      const imgSrc = escapeHtml(w.imageUrl || starfleetEmblemUrl());
      return `    <div class="lcars-image-frame" style="${posStyle}border-color:${color};">
      <div class="lcars-image-top" style="background:${color};">
        <span class="lcars-image-title" style="color:${color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
      </div>
      <div class="lcars-image-stage">
        <img src="${imgSrc}" alt="${escapeHtml(w.label)}" />
      </div>
      <div class="lcars-image-base">
        <span style="flex:1.2;background:${color};"></span>
        <span style="flex:0.8;background:${secColor};"></span>
        <span style="flex:1.4;background:${resolveColor(theme, 'highlight')};"></span>
        <span style="flex:0.9;background:${resolveColor(theme, 'secondary')};"></span>
        <span style="flex:1;background:${color};"></span>
      </div>
    </div>`;
    }

    case 'emblem': {
      const imgSrc = escapeHtml(w.imageUrl || starfleetEmblemUrl());
      return `    <div class="lcars-emblem" style="${posStyle}border-color:${color};">
      <img src="${imgSrc}" alt="${escapeHtml(w.label)}" class="lcars-emblem-img" />
      <div class="lcars-emblem-copy">
        <div class="lcars-emblem-title" style="color:${color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</div>
        ${w.sublabel ? `<div class="lcars-emblem-sub" style="color:${secColor};${typoCss(t, t.sublabel)}">${escapeHtml(w.sublabel)}</div>` : ''}
      </div>
    </div>`;
    }

    case 'heading': {
      return `    <div class="lcars-heading" style="${posStyle}color:${color};text-align:${w.align ?? 'left'};">
      <div class="title" style="${typoCss(t, zoneLabelSize)}">${escapeHtml(w.label)}</div>
      ${w.bodyText ? `<div class="sub" style="${typoCss(t, t.sublabel)}">${escapeHtml(w.bodyText)}</div>` : ''}
    </div>`;
    }

    case 'blockquote': {
      return `    <blockquote class="lcars-blockquote" style="${posStyle}">
      <div class="lcars-blockquote-bar" style="background:${color};"></div>
      <div class="lcars-blockquote-content">
        <div class="lcars-blockquote-title" style="color:${color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</div>
        <p style="color:${secColor};${typoCss(t, t.sublabel)}">${escapeHtml(w.bodyText ?? '')}</p>
      </div>
    </blockquote>`;
    }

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
  }
}

export function exportToStandaloneHtml(doc: LayoutDocument): string {
  const theme = resolveTheme(doc.config);
  // Hidden widgets (§4.3) are excluded from exports but kept in the document.
  // A group is measured by its derived frame (Phase 3), so the
  // sub-grid annotation describes the frame the export shows.
  const widgetsHtml = doc.widgets
    .filter((w) => !w.hidden)
    .map((w) => {
      const eff =
        w.type === 'group' ? { ...w, ...groupFrameRect(w, doc.widgets, doc.config) } : w;
      return withSubGridAttr(renderWidgetHtml(w, doc), eff);
    })
    .join('\n');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(doc.config.title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Antonio:wght@400;600;700&family=JetBrains+Mono:wght@500&display=swap" rel="stylesheet" />
  <style>
    :root {
      --lcars-bg: ${theme.background};
      --lcars-primary: ${theme.colors.primary};
      --lcars-secondary: ${theme.colors.secondary};
      --lcars-accent: ${theme.colors.accent};
      --lcars-info: ${theme.colors.info};
      --lcars-highlight: ${theme.colors.highlight};
      --lcars-muted: ${theme.colors.muted};
      --lcars-ice: ${theme.colors.ice};
      --lcars-alert: ${theme.colors.alert};
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      background: var(--lcars-bg);
      color: var(--lcars-primary);
      font-family: 'Antonio', sans-serif;
      text-transform: uppercase;
      min-height: 100vh;
      padding: 20px;
    }
    .lcars-grid {
      display: grid;
      position: relative;
      grid-template-columns: repeat(${doc.config.columns}, minmax(0, 1fr));
      grid-auto-rows: ${doc.config.rowHeight}px;
      gap: ${doc.config.gap}px;
      max-width: ${doc.config.targetWidth ?? 1400}px;
      margin: 0 auto;
    }
    .lcars-elbow { position: relative; overflow: hidden; }
    .lcars-elbow-svg { display: block; width: 100%; height: 100%; }
    .lcars-elbow-label { position: absolute; display: flex; color: #000; font-weight: 700; font-size: 1rem; letter-spacing: 0.06em; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
    .lcars-bar { display: flex; align-items: center; gap: 10px; }
    .lcars-bar-fill { flex: 1; height: 100%; }
    .lcars-bar-title { font-size: 1.45rem; font-weight: 700; white-space: nowrap; letter-spacing: 0.06em; }
    .lcars-bar-cap { width: 32px; height: 100%; }
    .lcars-text-bar { display: flex; align-items: center; border-radius: 999px; padding: 0 28px; }
    .lcars-text-bar-label { background: var(--lcars-bg); padding: 2px 12px; font-size: 1.2rem; font-weight: 700; letter-spacing: 0.06em; }
    .lcars-bar-panel { display: flex; align-items: stretch; gap: 6px; padding: 8px 0; position: relative; }
    .bp-label { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); background: var(--lcars-bg); padding: 2px 10px; font-size: 0.85rem; font-weight: 700; letter-spacing: 0.08em; white-space: nowrap; }
    .bp-seg { position: relative; height: 100%; }
    .bp-notch-top::after { content: ''; position: absolute; top: 0; left: 16%; right: 16%; height: 42%; background: var(--lcars-bg); border-radius: 0 0 10px 10px; }
    .bp-notch-bottom::after { content: ''; position: absolute; bottom: 0; left: 16%; right: 16%; height: 42%; background: var(--lcars-bg); border-radius: 10px 10px 0 0; }
    .lcars-cap { display: flex; align-items: flex-end; justify-content: flex-end; padding: 6px 12px; color: #000; font-weight: 700; }
    .lcars-btn { border: none; cursor: pointer; display: flex; align-items: flex-end; justify-content: space-between; padding: 8px 14px; color: #000; font-family: inherit; font-weight: 700; font-size: 1rem; letter-spacing: 0.05em; transition: filter 0.15s; }
    .lcars-btn:hover, .lcars-flatside:hover, .lcars-key:hover { filter: brightness(1.14); }
    .lcars-btn .code, .lcars-flatside .code { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; opacity: 0.78; }
    .lcars-flatside { border: none; background: transparent; cursor: pointer; display: flex; align-items: stretch; gap: 5px; font-family: inherit; padding: 0; }
    .lcars-flatside-cap { width: 16px; }
    .lcars-flatside-body { flex: 1; border-radius: 0 999px 999px 0; display: flex; align-items: flex-end; justify-content: space-between; padding: 8px 18px 8px 12px; color: #000; font-weight: 700; font-size: 1rem; letter-spacing: 0.05em; }
    .lcars-group { display: flex; gap: ${doc.config.gap}px; }
    .lcars-keypad-wrap { flex: 1; display: flex; gap: 8px; padding: 8px 10px 4px; }
    .lcars-keypad-rail { width: 12px; border-radius: 999px; }
    .lcars-keypad-grid { flex: 1; display: grid; grid-template-columns: repeat(2, 1fr); gap: 6px; }
    .lcars-key { border: none; border-radius: 999px; cursor: pointer; color: #000; font-family: inherit; font-weight: 700; font-size: 1rem; padding: 4px 10px; }
    .lcars-keypad-footer { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; padding: 4px 10px 10px; }
    .lcars-key-cmd { font-size: 0.78rem; letter-spacing: 0.06em; }
    .lcars-slider-box { border: 2px solid; border-radius: 12px; padding: 6px 12px; display: flex; flex-direction: column; justify-content: center; gap: 4px; background: #060608; }
    .lcars-slider-head { display: flex; justify-content: space-between; font-size: 0.9rem; font-weight: 600; }
    .lcars-toggle { border: 2px solid; border-radius: 999px; background: #060608; display: flex; align-items: center; justify-content: space-between; padding: 4px 6px 4px 16px; cursor: pointer; font-family: inherit; font-weight: 700; }
    .lcars-toggle-state { color: #000; padding: 4px 14px; border-radius: 999px; font-size: 0.85rem; }
    .lcars-panel { border: 2px solid; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; background: #050507; }
    .lcars-panel-head { color: #000; font-weight: 700; font-size: 0.9rem; padding: 3px 12px; letter-spacing: 0.08em; display: flex; align-items: center; justify-content: space-between; }
    .lcars-acc-list { flex: 1; overflow-y: auto; padding: 8px; display: flex; flex-direction: column; gap: 6px; }
    .lcars-acc-trigger { width: 100%; border: none; border-radius: 999px; padding: 5px 14px; color: #000; font-family: inherit; font-weight: 700; font-size: 0.85rem; display: flex; justify-content: space-between; cursor: pointer; }
    .lcars-acc-body { display: none; padding: 6px 10px; margin: 4px 8px 0; border-left: 3px solid; font-size: 0.8rem; color: #ddd; text-transform: none; line-height: 1.4; }
    .lcars-acc-item.is-open .lcars-acc-body { display: block; }
    .lcars-readout-body { flex: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; padding: 8px; }
    .lcars-readout-val, .lcars-clock-time { font-size: 2.1rem; font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
    .lcars-readout-val span { font-size: 1rem; margin-left: 4px; opacity: 0.85; }
    .lcars-readout-sub { font-size: 0.75rem; color: #aaa; margin-top: 4px; letter-spacing: 0.08em; }
    .lcars-graph-bars { flex: 1; display: flex; align-items: flex-end; gap: 8px; padding: 10px 12px 6px; }
    .lcars-bar-col { flex: 1; height: 100%; display: flex; flex-direction: column; align-items: center; gap: 4px; font-size: 0.75rem; }
    .lcars-bar-track { flex: 1; width: 100%; background: #141418; display: flex; align-items: flex-end; border-radius: 4px; overflow: hidden; }
    .lcars-bar-val { width: 100%; }
    .lcars-status-list { flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 6px; padding: 8px 12px; }
    .lcars-status-row { display: flex; align-items: center; gap: 8px; font-size: 0.85rem; }
    .lcars-status-pill { width: 16px; height: 8px; border-radius: 999px; }
    .lcars-status-name { flex: 1; color: #ddd; }
    .lcars-status-val { font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; }
    .lcars-bullet-list { list-style: none; flex: 1; display: flex; flex-direction: column; justify-content: center; gap: 8px; padding: 10px 14px; }
    .lcars-bullet-row { display: flex; align-items: center; gap: 10px; font-size: 0.9rem; color: #e5e5e5; }
    .lcars-bullet-oval { width: 18px; height: 9px; border-radius: 999px; flex-shrink: 0; }
    .lcars-cascade { flex: 1; padding: 8px 12px; font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; line-height: 1.5; }
    .lcars-cascade-bullets { display: flex; flex-direction: column; justify-content: center; gap: 5px; }
    .lcars-cascade-row { display: flex; align-items: center; gap: 10px; }
    .lcars-cascade-pill { color: #000; font-weight: 700; font-size: 0.68rem; padding: 1px 10px; border-radius: 999px; }
    .lcars-image-frame { border: 2px solid; border-radius: 20px; overflow: hidden; display: flex; flex-direction: column; background: #000; }
    .lcars-image-top { height: 22px; display: flex; align-items: center; justify-content: flex-end; padding: 0 18px; }
    .lcars-image-title { background: #000; padding: 0 8px; font-size: 0.82rem; font-weight: 700; letter-spacing: 0.08em; }
    .lcars-image-stage { flex: 1; display: flex; align-items: center; justify-content: center; padding: 10px; overflow: hidden; }
    .lcars-image-stage img { max-width: 100%; max-height: 100%; object-fit: contain; }
    .lcars-image-base { height: 14px; display: flex; gap: 5px; padding: 2px 8px; }
    .lcars-emblem { border-left: 8px solid; border-radius: 12px; display: flex; align-items: center; gap: 14px; padding: 10px 16px; background: #050507; }
    .lcars-emblem-img { height: 76%; max-height: 76px; width: auto; object-fit: contain; }
    .lcars-emblem-title { font-size: 1.8rem; font-weight: 700; letter-spacing: 0.08em; line-height: 1; }
    .lcars-emblem-sub { font-size: 0.82rem; letter-spacing: 0.12em; margin-top: 4px; }
    .lcars-heading { display: flex; flex-direction: column; justify-content: center; }
    .lcars-heading .title { font-size: 1.6rem; font-weight: 700; }
    .lcars-heading .sub { font-size: 0.85rem; opacity: 0.75; }
    .lcars-blockquote { display: flex; gap: 12px; padding: 8px 12px; background: #050507; border-radius: 12px; }
    .lcars-blockquote-bar { width: 10px; border-radius: 999px; flex-shrink: 0; }
    .lcars-blockquote-title { font-size: 0.95rem; font-weight: 700; letter-spacing: 0.08em; margin-bottom: 4px; }
    .lcars-blockquote-content p { font-size: 0.82rem; text-transform: none; line-height: 1.4; }
    .lcars-power-flow { overflow: hidden; }
    .lcars-power-flow svg { display: block; width: 100%; height: 100%; }
    .lcars-hero-val { font-weight: 700; font-variant-numeric: tabular-nums; line-height: 1; }
    .lcars-hero-val span { font-size: 0.5em; margin-left: 4px; opacity: 0.85; }
    .lcars-status-strip { border: 2px solid; border-radius: 10px; overflow: hidden; display: flex; align-items: stretch; background: #050507; }
    .lcars-strip-item { flex: 1; display: flex; align-items: center; gap: 8px; padding: 4px 12px; min-width: 0; }
    .lcars-chart-legend { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 12px; padding: 4px 12px; }
    .lcars-chart-legend-item { display: flex; align-items: center; gap: 6px; min-width: 0; }
    .lcars-chart-chip { width: 10px; height: 10px; border-radius: 2px; flex-shrink: 0; }
    .lcars-chart-val { font-family: 'JetBrains Mono', monospace; }
    .lcars-strip-item + .lcars-strip-item { border-left: 2px solid; border-left-color: inherit; }
    .lcars-strip-label { color: #aaa; letter-spacing: 0.08em; }
    .lcars-strip-val { font-weight: 700; letter-spacing: 0.06em; white-space: nowrap; }
    /* Alert-symbol bar sweep (borrowed from LCARdS — see
       src/utils/alertSymbol.ts): same keyframes as src/index.css, so
       the exported page sweeps exactly like the canvas. */
    @keyframes lcars-alert-bar-sweep {
      0% { stroke: var(--alert-lead); opacity: 1; }
      20% { stroke: var(--alert-trail); opacity: 1; }
      100% { stroke: var(--alert-trail); opacity: 0.25; }
    }
    .lcars-alert-bar {
      animation-name: lcars-alert-bar-sweep;
      animation-duration: var(--alert-cycle, 2s);
      animation-timing-function: linear;
      animation-iteration-count: infinite;
      animation-delay: var(--alert-delay, 0s);
    }
    @media (prefers-reduced-motion: reduce) {
      .lcars-alert-bar { animation: none; }
    }
    /* Alert-band dash sweep (borrowed from LCARdS — see
       src/utils/alertBand.ts): same keyframes as src/index.css.
       The crawl style is the same travelling colour flash with no
       swell at all — fixed-height dashes, colour only. */
    @keyframes lcars-alert-band-sweep {
      0% { fill: var(--band-trail); transform: scaleY(1); }
      8% { fill: color-mix(in srgb, var(--band-trail) 35%, white); transform: scaleY(var(--band-grow, 2)); }
      30% { fill: var(--band-trail); transform: scaleY(1); }
      100% { fill: var(--band-trail); transform: scaleY(1); }
    }
    .lcars-alert-band-dash {
      animation-name: lcars-alert-band-sweep;
      animation-duration: var(--band-cycle, 2s);
      animation-timing-function: linear;
      animation-iteration-count: infinite;
      animation-delay: var(--band-delay, 0s);
      transform-box: fill-box;
      transform-origin: center;
    }
    @keyframes lcars-alert-band-crawl {
      0% { fill: var(--band-trail); }
      8% { fill: color-mix(in srgb, var(--band-trail) 35%, white); }
      30% { fill: var(--band-trail); }
      100% { fill: var(--band-trail); }
    }
    .lcars-alert-band-crawl {
      animation-name: lcars-alert-band-crawl;
      animation-duration: var(--band-cycle, 2s);
      animation-timing-function: linear;
      animation-iteration-count: infinite;
      animation-delay: var(--band-delay, 0s);
    }
    @media (prefers-reduced-motion: reduce) {
      .lcars-alert-band-dash { animation: none; }
      .lcars-alert-band-crawl { animation: none; }
    }
  </style>
</head>
<body>
  <main class="lcars-grid">
${widgetsHtml}
  </main>
  <script>
    // True two-arc elbows (Phase 2, §3.2): the SVG paths above are generated
    // for the preset cell size. If the grid renders at a different size
    // (narrower viewport), regenerate them at 1:1 px so the arcs stay
    // circular. Compact port of src/utils/elbowGeometry.ts — same classic
    // rule (outer = pillar/2, inner = outer/2), same cut model.
    (function () {
      function r2(n) { return Math.round(n * 100) / 100; }
      function arc(r, x, y, s) {
        return r <= 0 ? 'L ' + r2(x) + ' ' + r2(y)
          : 'A ' + r2(r) + ' ' + r2(r) + ' 0 0 ' + s + ' ' + r2(x) + ' ' + r2(y);
      }
      function cornerPath(W, H, pw, bh, Ro, Ri) {
        return 'M ' + r2(Ro) + ' 0 L ' + r2(W) + ' 0 L ' + r2(W) + ' ' + r2(bh) +
          ' L ' + r2(pw + Ri) + ' ' + r2(bh) + ' ' + arc(Ri, pw, bh + Ri, 0) +
          ' L ' + r2(pw) + ' ' + r2(H) + ' L 0 ' + r2(H) + ' L 0 ' + r2(Ro) + ' ' +
          arc(Ro, Ro, 0, 1) + ' Z';
      }
      function diagPath(W, H, pw, bh, Ro, Ri, ang) {
        var a = Math.max(0, Math.min(90, ang)) * Math.PI / 180;
        var ocH = Ro * Math.cos(a), ocV = Ro * Math.sin(a);
        var icH = Ri * Math.cos(a), icV = Ri * Math.sin(a);
        return 'M ' + r2(ocH) + ' 0 L ' + r2(W) + ' 0 L ' + r2(W) + ' ' + r2(bh) +
          ' L ' + r2(pw + icH) + ' ' + r2(bh) + ' L ' + r2(pw) + ' ' + r2(bh + icV) +
          ' L ' + r2(pw) + ' ' + r2(H) + ' L 0 ' + r2(H) + ' L 0 ' + r2(ocV) +
          ' L ' + r2(ocH) + ' 0 Z';
      }
      function containedPath(W, H, pw, bh, Ro, Ri) {
        var pwC = Math.min(pw, Math.max(4, (W - 8) / 2));
        var riC = Math.max(0, Math.min(Ri, (W - 2 * pwC) / 2));
        return 'M ' + r2(Ro) + ' 0 ' + arc(Ro, 0, Ro, 0) +
          ' L 0 ' + r2(H) + ' L ' + r2(pwC) + ' ' + r2(H) +
          ' L ' + r2(pwC) + ' ' + r2(bh + riC) + ' ' + arc(riC, pwC + riC, bh, 1) +
          ' L ' + r2(W - (pwC + riC)) + ' ' + r2(bh) + ' ' + arc(riC, W - pwC, bh + riC, 1) +
          ' L ' + r2(W - pwC) + ' ' + r2(H) + ' L ' + r2(W) + ' ' + r2(H) +
          ' L ' + r2(W) + ' ' + r2(Ro) + ' ' + arc(Ro, W - Ro, 0, 0) +
          ' L ' + r2(Ro) + ' 0 Z';
      }
      function canonical(v, W, H, pw, bh, Ro, Ri, ang) {
        if (v === 'header-contained' || v === 'footer-contained') return containedPath(W, H, pw, bh, Ro, Ri);
        if (v === 'header-open' || v === 'footer-open') return 'M 0 0 L ' + r2(W) + ' 0 L ' + r2(W) + ' ' + r2(bh) + ' L 0 ' + r2(bh) + ' Z';
        if (v.indexOf('diagonal-cap') === 0) return diagPath(W, H, pw, bh, Ro, Ri, ang);
        return cornerPath(W, H, pw, bh, Ro, Ri);
      }
      function mirror(v, W, H) {
        if (v === 'top-right' || v === 'diagonal-cap-right') return 'translate(' + r2(W) + ' 0) scale(-1 1)';
        if (v === 'bottom-left' || v === 'diagonal-cap-footer-left') return 'translate(0 ' + r2(H) + ') scale(1 -1)';
        if (v === 'bottom-right' || v === 'footer-contained' || v === 'footer-open' || v === 'diagonal-cap-footer-right') return 'translate(' + r2(W) + ' ' + r2(H) + ') scale(-1 -1)';
        return '';
      }
      function rebuild(svg) {
        var cell = svg.parentElement;
        var W = cell.clientWidth, H = cell.clientHeight;
        if (!W || !H) return;
        var v = svg.dataset.variant || 'top-left';
        var bh = Math.max(4, Math.min(+svg.dataset.barh || 28, H - 4));
        var pw = Math.max(4, Math.min(+svg.dataset.pilw || 124, W - 4));
        var outerSet = svg.dataset.outer !== '';
        var outer = outerSet ? +svg.dataset.outer : pw / 2;
        var inner = svg.dataset.inner === '' ? (outerSet && outer > bh ? outer - bh : outer / 2) : +svg.dataset.inner;
        var Ro = Math.max(0, Math.min(outer, W, H));
        var Ri = Math.max(0, Math.min(inner, Ro, W - pw, H - bh));
        var ang = +svg.dataset.angle || 45;
        var g = svg.querySelector(':scope > g');
        var paths = svg.querySelectorAll('path');
        svg.setAttribute('width', W);
        svg.setAttribute('height', H);
        svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
        var m = mirror(v, W, H);
        if (m) g.setAttribute('transform', m); else g.removeAttribute('transform');
        paths[0].setAttribute('d', canonical(v, W, H, pw, bh, Ro, Ri, ang));
        if (paths.length > 1) {
          var gap = +svg.dataset.gap || 4;
          var ix = pw + gap, iy = bh + gap;
          var iw = W - ix, ih = H - iy;
          var pw2 = Math.max(8, Math.round(pw / 3));
          var bh2 = Math.max(6, Math.round(bh / 2));
          var Ro2 = Math.max(0, Ri - gap);
          var Ri2 = Ro2 > bh2 ? Ro2 - bh2 : Ro2 / 2;
          var innerG = g.querySelector('g');
          if (iw > pw2 + 8 && ih > bh2 + 8) {
            var Ro2c = Math.max(0, Math.min(Ro2, iw, ih));
            var Ri2c = Math.max(0, Math.min(Ri2, Ro2c, iw - pw2, ih - bh2));
            innerG.setAttribute('transform', 'translate(' + r2(ix) + ' ' + r2(iy) + ')');
            paths[1].setAttribute('d', canonical(v, iw, ih, pw2, bh2, Ro2c, Ri2c, ang));
          } else {
            paths[1].setAttribute('d', '');
          }
        }
      }
      document.querySelectorAll('.lcars-elbow-svg').forEach(function (svg) {
        rebuild(svg);
        new ResizeObserver(function () { rebuild(svg); }).observe(svg.parentElement);
      });
    })();
    document.querySelectorAll('.lcars-btn[data-active-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const isActive = btn.dataset.active === '1';
        btn.dataset.active = isActive ? '0' : '1';
        btn.style.background = isActive ? btn.dataset.color : btn.dataset.activeColor;
      });
    });
    document.querySelectorAll('.lcars-flatside').forEach((btn) => {
      btn.addEventListener('click', () => {
        const isActive = btn.dataset.active === '1';
        btn.dataset.active = isActive ? '0' : '1';
        const c = isActive ? btn.dataset.color : btn.dataset.activeColor;
        btn.querySelectorAll('.lcars-flatside-cap, .lcars-flatside-body').forEach((el) => { el.style.background = c; });
      });
    });
    document.querySelectorAll('.lcars-toggle').forEach((btn) => {
      btn.addEventListener('click', () => {
        const next = btn.dataset.state !== '1';
        btn.dataset.state = next ? '1' : '0';
        const c = next ? btn.dataset.activeColor : btn.dataset.color;
        btn.style.borderColor = c;
        btn.querySelector('.lcars-toggle-label').style.color = c;
        const badge = btn.querySelector('.lcars-toggle-state');
        badge.style.background = c;
        badge.textContent = next ? btn.dataset.on : btn.dataset.off;
      });
    });
    document.querySelectorAll('.lcars-acc-trigger').forEach((trigger) => {
      trigger.addEventListener('click', () => {
        const item = trigger.closest('.lcars-acc-item');
        const isOpen = item.classList.toggle('is-open');
        trigger.querySelector('.lcars-acc-chevron').textContent = isOpen ? '−' : '+';
      });
    });
    document.querySelectorAll('.lcars-keypad').forEach((pad) => {
      let buf = '';
      const readout = pad.querySelector('.lcars-keypad-readout');
      pad.querySelectorAll('.lcars-key[data-key]').forEach((k) => {
        k.addEventListener('click', () => {
          buf = (buf + k.dataset.key).slice(-8);
          readout.textContent = buf || '----';
        });
      });
      pad.querySelectorAll('.lcars-key-cmd').forEach((cmd) => {
        cmd.addEventListener('click', () => {
          const label = (cmd.dataset.cmd || '').toUpperCase();
          if (label.includes('CLEAR')) { buf = ''; readout.textContent = '----'; }
          else { readout.textContent = buf ? 'OK:' + buf : label; buf = ''; }
        });
      });
    });
    function tickClock() {
      const now = new Date();
      const t = now.toTimeString().slice(0, 8);
      document.querySelectorAll('.lcars-clock-time').forEach((el) => { el.textContent = t; });
    }
    tickClock();
    setInterval(tickClock, 1000);
  </script>
</body>
</html>`;
}

/** Escape a string as a valid YAML double-quoted scalar. */
function yamlStr(value: string): string {
  return JSON.stringify(value);
}

export function exportToLcardsYaml(doc: LayoutDocument): string {
  const theme = resolveTheme(doc.config);
  const lines: string[] = [
    `# LCARdS / HA-LCARS Dashboard Configuration`,
    `# Generated by LCARdS Studio`,
    `# Note: per-widget font sizes, the type scale and canvas presets are`,
    `# intentionally NOT exported here — HA themes control text sizes.`,
    `# Font sizes live in the JSON export and the HTML export.`,
    `title: ${yamlStr(doc.config.title)}`,
    `views:`,
    `  - title: ${yamlStr(doc.config.title)}`,
    `    path: lcars-console`,
    `    theme: ${yamlStr(`LCARS ${theme.name}`)}`,
    `    type: custom:grid-layout`,
    `    layout:`,
    `      grid-template-columns: repeat(${doc.config.columns}, 1fr)`,
    `      grid-auto-rows: ${doc.config.rowHeight}px`,
    `      grid-gap: ${doc.config.gap}px`,
    `    cards:`,
  ];

  for (const w of doc.widgets.filter((w) => !w.hidden)) {
    const colorHex = resolveColor(theme, w.color);
    const cardType =
      w.type === 'elbow'
        ? 'custom:lcards-elbow'
        : w.type === 'bar' || w.type === 'text-bar' || w.type === 'bar-panel'
        ? 'custom:lcards-bar'
        : w.type === 'button' || w.type === 'flatside-button' || w.type === 'button-group' || w.type === 'dpad' || w.type === 'alert-symbol'
        ? 'custom:lcards-button'
        : w.type === 'keypad'
        ? 'custom:lcards-keypad'
        : w.type === 'accordion'
        ? 'custom:lcards-accordion'
        : w.type === 'slider'
        ? 'custom:lcards-slider'
        : w.type === 'toggle'
        ? 'custom:lcards-toggle'
        : w.type === 'gauge'
        ? 'custom:lcards-gauge'
        : w.type === 'power-flow'
        ? 'custom:lcards-power-flow'
        : w.type === 'power-node'
        ? 'custom:lcards-power-node'
        : w.type === 'flow-line'
        ? 'custom:lcards-flow-line'
        : w.type === 'hero-readout'
        ? 'custom:lcards-card'
        : w.type === 'status-strip'
        ? 'custom:lcards-card'
        : w.type === 'bar-graph' || w.type === 'line-chart'
        ? 'custom:lcards-graph'
        : w.type === 'schematic'
        ? 'custom:lcards-msd'
        : w.type === 'cascade'
        ? 'custom:lcards-cascade'
        : w.type === 'image-frame' || w.type === 'emblem'
        ? 'custom:lcards-picture'
        : 'custom:lcards-card';

    lines.push(`      - type: ${cardType}`);
    lines.push(`        name: ${yamlStr(w.label)}`);
    // Phase 6, §5.2: a Home Assistant binding is the entity (the
    // Inspector mirrors it into entityId; fall back to the binding
    // path when a doc predates that). Other sources are comments —
    // Home Assistant has no field for them, and the static value is
    // the fallback.
    if (w.binding?.source === 'home-assistant') {
      lines.push(`        entity: ${w.entityId ?? w.binding.path}`);
    } else if (w.entityId) {
      lines.push(`        entity: ${w.entityId}`);
    }
    if (w.binding && w.binding.source !== 'home-assistant') {
      lines.push(
        `        # binding: ${w.binding.source}:${w.binding.path} — not a Home Assistant entity; static value is the fallback`,
      );
    }
    if (w.type === 'power-flow') {
      // Phase 3, §3.1: the node/edge model is emitted explicitly so the
      // new fields are not silently dropped (HA has no native flow card).
      lines.push(`        power_flow:`);
      lines.push(`          preset: ${w.powerFlowPreset ?? 'custom'}`);
      if (w.flowWidthExtra != null) lines.push(`          flow_width_extra_px: ${w.flowWidthExtra}`);
      if (w.flowAlternateColors != null) lines.push(`          flow_alternate_colors: ${w.flowAlternateColors ? 'true' : 'false'}`);
      if (w.flowShowArrow != null) lines.push(`          show_arrow: ${w.flowShowArrow ? 'true' : 'false'}`);
      if (w.stringGraphs != null) lines.push(`          string_graphs: ${w.stringGraphs ? 'true' : 'false'}`);
      if (w.hiddenStrings?.length) lines.push(`          hidden_strings: [${w.hiddenStrings.join(', ')}]`);
      lines.push(`          nodes:`);
      for (const n of w.nodes ?? []) {
        lines.push(`            - id: ${n.id}`);
        lines.push(`              label: ${yamlStr(n.label)}`);
        lines.push(`              kind: ${n.kind}`);
        lines.push(`              value: ${n.value}`);
        lines.push(`              state: ${n.state}`);
        if (n.model) lines.push(`              model: ${yamlStr(n.model)}`);
        if (n.binding?.source === 'home-assistant') {
          lines.push(`              entity: ${n.binding.path}`);
        } else if (n.binding) {
          lines.push(
            `              # binding: ${n.binding.source}:${n.binding.path} — not a Home Assistant entity`,
          );
        }
      }
      lines.push(`          edges:`);
      for (const e of w.edges ?? []) {
        lines.push(`            - from: ${e.from}`);
        lines.push(`              to: ${e.to}`);
        if (e.label) lines.push(`              label: ${yamlStr(e.label)}`);
      }
    }
    if (w.type === 'power-node') {
      // Generic power node (mini-plan Phase 1): the node fields are
      // emitted explicitly so the new fields are not silently dropped
      // (HA has no native power-node card).
      lines.push(`        power_node:`);
      if (w.powerNodeKind) lines.push(`          kind: ${w.powerNodeKind}`);
      if (w.powerNodeRole) lines.push(`          role: ${w.powerNodeRole}`);
      if (w.powerNodeState) lines.push(`          state: ${w.powerNodeState}`);
      lines.push(`          value: ${w.value ?? 0}`);
      if (w.unit) lines.push(`          unit: ${yamlStr(w.unit)}`);
      if (w.sublabel) lines.push(`          sublabel: ${yamlStr(w.sublabel)}`);
      if (w.powerNodeModel) lines.push(`          model: ${yamlStr(w.powerNodeModel)}`);
      const specLines = powerNodeSpecLines(w);
      if (specLines.length > 0) {
        lines.push(`          spec_lines:`);
        for (const line of specLines) lines.push(`            - ${yamlStr(line)}`);
      }
      if (w.powerNodeSecondaryValue != null) {
        lines.push(`          secondary_value: ${w.powerNodeSecondaryValue}`);
        if (w.powerNodeSecondaryUnit) {
          lines.push(`          secondary_unit: ${yamlStr(w.powerNodeSecondaryUnit)}`);
        }
      }
      if (w.powerNodeShowIcon != null) {
        lines.push(`          show_icon: ${w.powerNodeShowIcon ? 'true' : 'false'}`);
      }
      if (w.powerNodeShowSecondary != null) {
        lines.push(`          show_secondary: ${w.powerNodeShowSecondary ? 'true' : 'false'}`);
      }
      if (w.powerNodeShowStrings != null) {
        lines.push(`          show_strings: ${w.powerNodeShowStrings ? 'true' : 'false'}`);
      }
      if (w.powerNodeShowGraph != null) {
        lines.push(`          show_graph: ${w.powerNodeShowGraph ? 'true' : 'false'}`);
      }
      if (w.powerNodeShowState != null) {
        lines.push(`          show_state: ${w.powerNodeShowState ? 'true' : 'false'}`);
      }
      if (w.hiddenStrings?.length) lines.push(`          hidden_strings: [${w.hiddenStrings.join(', ')}]`);
    }
    if (w.type === 'dpad') {
      // D-pad (borrowed from LCARdS — see src/utils/dpad.ts): LCARdS
      // has a real dpad component (`custom:lcards-button`,
      // `component: dpad`), so this maps onto it directly. A segment's
      // Home Assistant binding is its entity; other sources are
      // comments. The tap action is a comment too — the Studio stores
      // the name, it never runs it, so wire it up in HA.
      lines.push(`        component: dpad`);
      lines.push(`        dpad:`);
      if (w.dpadShowLabels != null) {
        lines.push(`          show_labels: ${w.dpadShowLabels ? 'true' : 'false'}`);
      }
      lines.push(`          segments:`);
      for (const seg of resolveDpadSegments(w.dpadSegments)) {
        lines.push(`            ${seg.id}:`);
        lines.push(`              label: ${yamlStr(seg.label)}`);
        if (seg.binding?.source === 'home-assistant') {
          lines.push(`              entity: ${seg.binding.path}`);
        } else if (seg.binding) {
          lines.push(
            `              # binding: ${seg.binding.source}:${seg.binding.path} — not a Home Assistant entity`,
          );
        }
        if (seg.color) lines.push(`              active_color: ${seg.color}`);
        if (seg.inactiveColor) lines.push(`              inactive_color: ${seg.inactiveColor}`);
        if (seg.active != null) lines.push(`              active: ${seg.active ? 'true' : 'false'}`);
        if (seg.action) {
          lines.push(
            `              # tap action: ${seg.action} — stored in the Studio; wire it up in HA`,
          );
        }
      }
    }
    if (w.type === 'alert-symbol') {
      // Alert symbol (borrowed from LCARdS — see src/utils/alertSymbol.ts):
      // LCARdS has a real alert component (`custom:lcards-button`,
      // `component: alert`, with `alert_text` / `sub_text` overlay
      // fields), so this maps onto it directly. The condition preset
      // name is LCARdS's (`condition_red`, …); the speed and animated
      // flags are the Studio's (LCARdS drives those from its animation
      // presets), emitted explicitly so they are not silently dropped.
      lines.push(`        component: alert`);
      lines.push(`        alert:`);
      lines.push(`          condition: condition_${w.alertCondition ?? 'red'}`);
      if (w.alertDisplay) lines.push(`          display: ${w.alertDisplay}`);
      if (w.alertBandGrow != null) lines.push(`          band_grow: ${w.alertBandGrow}`);
      if (w.alertBandStyle) lines.push(`          band_style: ${w.alertBandStyle}`);
      if (w.alertText) lines.push(`          alert_text: ${yamlStr(w.alertText)}`);
      if (w.subText) lines.push(`          sub_text: ${yamlStr(w.subText)}`);
      if (w.alertSpeed != null) lines.push(`          speed_x: ${w.alertSpeed}`);
      if (w.animated != null) lines.push(`          animated: ${w.animated ? 'true' : 'false'}`);
    }
    if (w.type === 'flow-line') {
      // Flow line (mini-plan Phase 2): endpoints + faces + per-line
      // settings, emitted explicitly so they are not silently dropped
      // (HA has no native flow-line card). A dangling line still emits
      // its (missing) endpoint ids — the reference is data, not an error.
      lines.push(`        flow_line:`);
      if (w.flowLineFrom) lines.push(`          from: ${w.flowLineFrom}`);
      if (w.flowLineTo) lines.push(`          to: ${w.flowLineTo}`);
      if (w.flowLineFromFace) lines.push(`          from_face: ${w.flowLineFromFace}`);
      if (w.flowLineToFace) lines.push(`          to_face: ${w.flowLineToFace}`);
      if (w.label) lines.push(`          label: ${yamlStr(w.label)}`);
      if (w.flowLineWidthExtra != null) lines.push(`          width_extra_px: ${w.flowLineWidthExtra}`);
      if (w.flowLineDuration != null) lines.push(`          duration_s: ${w.flowLineDuration}`);
      if (w.flowLineSpeed != null) lines.push(`          speed_x: ${w.flowLineSpeed}`);
      if (w.flowLineColor) lines.push(`          color: ${w.flowLineColor}`);
      if (w.flowLineAltColor) lines.push(`          alt_color: ${w.flowLineAltColor}`);
      if (w.flowLineAlternateColors != null) lines.push(`          alternate_colors: ${w.flowLineAlternateColors ? 'true' : 'false'}`);
      if (w.flowLineShowArrow != null) lines.push(`          show_arrow: ${w.flowLineShowArrow ? 'true' : 'false'}`);
      if (w.animated != null) lines.push(`          animated: ${w.animated ? 'true' : 'false'}`);
    }
    if (w.type === 'group') {
      // Group wrapper (mini-plan Phase 3): the child ids, emitted
      // explicitly so the membership is not silently dropped (HA has
      // no native group card — the frame is a visual container).
      lines.push(`        group:`);
      lines.push(`          children: [${(w.groupChildren ?? []).join(', ')}]`);
      if (w.locked != null) lines.push(`          locked: ${w.locked ? 'true' : 'false'}`);
      if (w.showFrameInPreview != null) {
        lines.push(`          show_frame_in_preview: ${w.showFrameInPreview ? 'true' : 'false'}`);
      }
    }
    if (w.type === 'hero-readout') {
      lines.push(`        value: ${w.value ?? 0}`);
      if (w.unit) lines.push(`        unit: ${yamlStr(w.unit)}`);
      if (w.sublabel) lines.push(`        direction: ${yamlStr(w.sublabel)}`);
    }
    if (w.type === 'status-strip') {
      lines.push(`        strip:`);
      for (const item of w.stripItems ?? []) {
        lines.push(`          - label: ${yamlStr(item.label)}`);
        lines.push(`            value: ${yamlStr(item.value)}`);
        lines.push(`            status: ${item.status}`);
        if (item.binding?.source === 'home-assistant') {
          lines.push(`            entity: ${item.binding.path}`);
        } else if (item.binding) {
          lines.push(
            `            # binding: ${item.binding.source}:${item.binding.path} — not a Home Assistant entity`,
          );
        }
      }
      lines.push(`        show_clock: ${w.showClock ? 'true' : 'false'}`);
    }
    if (w.type === 'line-chart') {
      // Line / Area Chart (Phase 7, §3.5): the range/area/min-max
      // options and the series list, so nothing is silently dropped.
      // HA has no native time-series card here — the graph card type
      // above carries the series as entities where bound.
      lines.push(`        line_chart:`);
      lines.push(`          time_range: ${w.chartTimeRange ?? '24h'}`);
      lines.push(`          show_area: ${w.chartShowArea !== false ? 'true' : 'false'}`);
      lines.push(`          show_min_max: ${w.chartShowMinMax !== false ? 'true' : 'false'}`);
      lines.push(`          series:`);
      for (const s of w.chartSeries ?? []) {
        lines.push(`            - label: ${yamlStr(s.label)}`);
        lines.push(`              color: ${yamlStr(resolveColor(theme, s.color))}`);
        if (s.binding?.source === 'home-assistant') {
          lines.push(`              entity: ${s.binding.path}`);
        } else if (s.binding) {
          lines.push(
            `              # binding: ${s.binding.source}:${s.binding.path} — not a Home Assistant entity; demo history is the fallback`,
          );
        }
      }
    }
    if (w.code) {
      lines.push(`        code: ${yamlStr(w.code)}`);
    }
    if (w.sound) {
      lines.push(`        sound: ${yamlStr(w.sound)}`);
    }
    if (w.type === 'elbow') {
      // LCARdS elbow config (Phase 2, §3.2): type/style/segment keys, so
      // the new curve, gap and angle fields are not silently dropped.
      const variant = w.corner ?? 'top-left';
      const barH = w.elbowBarSize ?? 28;
      const pilW = w.elbowPillarSize ?? 124;
      const radii = resolveElbowRadii(pilW, barH, w.elbowOuterCurve, w.elbowInnerCurve);
      const gap = w.elbowGap ?? 4;
      lines.push(`        elbow:`);
      lines.push(`          type: ${variant}`);
      lines.push(`          style: ${w.elbowStyle ?? 'simple'}`);
      if ((w.elbowStyle ?? 'simple') === 'segmented' && elbowSupportsSegmented(variant)) {
        lines.push(`          segments:`);
        lines.push(`            gap: ${gap}`);
        lines.push(`            outer_segment:`);
        lines.push(`              bar_width: ${pilW}`);
        lines.push(`              bar_height: ${barH}`);
        lines.push(`              outer_curve: ${radii.outer}`);
        lines.push(`              inner_curve: ${radii.inner}`);
        lines.push(`            inner_segment:`);
        lines.push(`              bar_width: ${Math.max(8, Math.round(pilW / 3))}`);
        lines.push(`              bar_height: ${Math.max(6, Math.round(barH / 2))}`);
        lines.push(`              outer_curve: ${Math.max(0, radii.inner - gap)}`);
      } else {
        lines.push(`          segment:`);
        lines.push(`            bar_width: ${pilW}`);
        lines.push(`            bar_height: ${barH}`);
        lines.push(`            outer_curve: ${radii.outer}`);
        lines.push(`            inner_curve: ${radii.inner}`);
        if (elbowIsDiagonalCap(variant)) {
          lines.push(`            diagonal_angle: ${w.elbowDiagonalAngle ?? 45}`);
        }
      }
    }
    if (w.capStyle) {
      lines.push(`        cap_style: ${w.capStyle}`);
    }
    if (w.imageUrl) {
      lines.push(`        image: ${yamlStr(w.imageUrl)}`);
    }
    lines.push(`        color: ${yamlStr(colorHex)}`);
    lines.push(`        view_layout:`);
    lines.push(`          grid-column: "${w.col} / span ${w.colSpan}"`);
    lines.push(`          grid-row: "${w.row} / span ${w.rowSpan}"`);
    // Sub-grid offsets ride as a comment: the Home Assistant card only
    // understands whole-cell placement, so the widget renders at the
    // rect above and the eighths are preserved here, not dropped.
    const subGrid = describeSubGridOffset(w);
    if (subGrid) {
      lines.push(`          # sub-grid: ${subGrid} (off the main grid)`);
    }
  }

  return lines.join('\n');
}

export { LayoutImportError, parseLayoutDocument, parseLayoutJson } from './layoutSchema';
