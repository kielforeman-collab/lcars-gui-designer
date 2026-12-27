import { resolveColor, resolveTheme } from '../../data/themes';
import type { LcarsWidget, LayoutDocument } from '../../types/lcars';
import { starfleetEmblemUrl } from '../assets';
import { emblemSvgMarkup } from '../emblemArt';
import {
  buildElbowPaths,
  elbowBarSide,
  elbowPillarSide,
  exportElbowCellSize,
} from '../elbowGeometry';
import { groupFrameRect } from '../groups';
import { resolveTypography, zoneFillFontSize } from '../typography';
import { renderSpecialWidgetHtml } from './htmlSpecialWidgets';
import { bindingAttr, escapeHtml, typoCss } from './shared';

function emblemHtml(w: LcarsWidget, cls: string): string {
  if (w.emblemVariant) {
    const svg = emblemSvgMarkup(w.emblemVariant, w.id);
    return svg.replace('<svg ', `<svg class="${cls}" `);
  }
  return `<img src="${escapeHtml(w.imageUrl || starfleetEmblemUrl())}" alt="${escapeHtml(w.label)}" class="${cls}" />`;
}

export function renderWidgetHtml(w: LcarsWidget, doc: LayoutDocument): string {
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

  const special = renderSpecialWidgetHtml(w, doc, {
    theme,
    color,
    secColor,
    posStyle,
    t,
  });
  if (special !== null) return special;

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
      return `    <div class="lcars-image-frame" style="${posStyle}border-color:${color};">
      <div class="lcars-image-top" style="background:${color};">
        <span class="lcars-image-title" style="color:${color};${typoCss(t, t.label)}">${escapeHtml(w.label)}</span>
      </div>
      <div class="lcars-image-stage">
        ${emblemHtml(w, 'lcars-image-img')}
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
      return `    <div class="lcars-emblem" style="${posStyle}border-color:${color};">
      ${emblemHtml(w, 'lcars-emblem-img')}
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

    default:
      return '';
  }
}
