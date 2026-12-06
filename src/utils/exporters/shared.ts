import type { LcarsWidget, LayoutDocument, WidgetBinding } from '../../types/lcars';
import { describeSubGridOffset } from '../grid';
import type { FlowLineBox } from '../powerFlow';
import type { ResolvedTypography } from '../typography';

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/** Escape a string as a valid YAML double-quoted scalar. */
export function yamlStr(value: string): string {
  return JSON.stringify(value);
}

/** `data-binding` attribute for a bound widget/node/item (Phase 6,
 *  §5.2): the structured binding as JSON, HTML-escaped. Absent when
 *  unbound. Lets downstream tooling — or a live-preview loader — find
 *  which field feeds each value. */
export function bindingAttr(binding: WidgetBinding | undefined): string {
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
export function withSubGridAttr(html: string, w: LcarsWidget): string {
  const desc = describeSubGridOffset(w);
  if (!desc || html.trimStart().startsWith('<!--')) return html;
  return html.replace(/>/, ` data-sub-grid="${desc}">`);
}

/** Inline typography CSS for an exported text element. */
export function typoCss(t: ResolvedTypography, size: number): string {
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
export function exportWidgetRect(w: LcarsWidget, doc: LayoutDocument): FlowLineBox {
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
