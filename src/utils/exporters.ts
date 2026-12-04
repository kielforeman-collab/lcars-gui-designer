import { LCARS_THEMES, resolveColor } from '../data/themes';
import { LcarsWidget, LayoutDocument } from '../types/lcars';

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderWidgetHtml(w: LcarsWidget, themeId: LayoutDocument['config']['themeId']): string {
  const theme = LCARS_THEMES[themeId];
  const color = resolveColor(theme, w.color);
  const secColor = resolveColor(theme, w.secondaryColor ?? 'accent');
  const posStyle = `grid-column:${w.col} / span ${w.colSpan};grid-row:${w.row} / span ${w.rowSpan};`;

  switch (w.type) {
    case 'elbow': {
      const corner = w.corner ?? 'top-left';
      const isTop = corner.startsWith('top');
      const isLeft = corner.endsWith('left');
      const radiusCorner =
        corner === 'top-left'
          ? 'border-top-left-radius:44px;'
          : corner === 'top-right'
          ? 'border-top-right-radius:44px;'
          : corner === 'bottom-left'
          ? 'border-bottom-left-radius:44px;'
          : 'border-bottom-right-radius:44px;';
      const barH = w.elbowBarSize ?? 28;
      const pilW = w.elbowPillarSize ?? 124;
      const cutoutPos = `${isTop ? `top:${barH}px;bottom:0;` : `top:0;bottom:${barH}px;`}${
        isLeft ? `left:${pilW}px;right:0;` : `left:0;right:${pilW}px;`
      }`;
      const cutoutRad =
        corner === 'top-left'
          ? 'border-top-left-radius:26px;'
          : corner === 'top-right'
          ? 'border-top-right-radius:26px;'
          : corner === 'bottom-left'
          ? 'border-bottom-left-radius:26px;'
          : 'border-bottom-right-radius:26px;';

      return `    <div class="lcars-elbow" style="${posStyle}background:${color};${radiusCorner}">
      <div class="lcars-elbow-cutout" style="${cutoutPos}${cutoutRad}"></div>
      <div class="lcars-elbow-label" style="${isLeft ? 'left:12px;text-align:right;' : 'right:12px;text-align:left;'}${
        isTop ? 'bottom:8px;' : 'top:8px;'
      }width:${Math.max(60, pilW - 24)}px;">${escapeHtml(w.label)}</div>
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
      <span class="lcars-bar-title" style="color:${color};">${escapeHtml(w.label)}</span>
      <div class="lcars-bar-cap" style="background:${secColor};${rad}"></div>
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
      return `    <div class="lcars-cap" style="${posStyle}background:${color};${rad}">${escapeHtml(w.label)}</div>`;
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
      <span class="code">${escapeHtml(w.code ?? '')}</span>
      <span>${escapeHtml(w.label)}</span>
    </button>`;
    }

    case 'button-group': {
      const isVert = (w.orientation ?? 'vertical') === 'vertical';
      const itemsHtml = (w.items ?? [])
        .map((item) => {
          const c = resolveColor(theme, item.color);
          return `      <button type="button" class="lcars-btn" style="background:${c};flex:1;">
        <span class="code">${escapeHtml(item.code)}</span>
        <span>${escapeHtml(item.label)}</span>
      </button>`;
        })
        .join('\n');
      return `    <div class="lcars-group" style="${posStyle}flex-direction:${isVert ? 'column' : 'row'};">\n${itemsHtml}\n    </div>`;
    }

    case 'slider': {
      const val = w.value ?? 50;
      const min = w.min ?? 0;
      const max = w.max ?? 100;
      const safeUnit = escapeHtml(w.unit ?? '%');
      return `    <div class="lcars-slider-box" style="${posStyle}border-color:${color};">
      <div class="lcars-slider-head">
        <span style="color:${color};">${escapeHtml(w.label)}</span>
        <span class="lcars-slider-val" style="color:${secColor};">${val}${safeUnit}</span>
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
      <span class="lcars-toggle-label" style="color:${active ? secColor : color};">${escapeHtml(w.label)}</span>
      <span class="lcars-toggle-state" style="background:${active ? secColor : color};">${escapeHtml(
        active ? w.onLabel ?? 'ONLINE' : w.offLabel ?? 'STANDBY'
      )}</span>
    </button>`;
    }

    case 'readout': {
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-readout-val" style="color:${secColor};">${w.value ?? 0}<span>${escapeHtml(w.unit ?? '')}</span></div>
        <div class="lcars-readout-sub">${escapeHtml(w.sublabel ?? w.entityId ?? '')}</div>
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
          <span>${escapeHtml(b.label)}</span>
        </div>`;
        })
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-graph-bars">\n${barsHtml}\n      </div>
    </div>`;
    }

    case 'gauge': {
      const pct = Math.min(100, Math.max(0, Math.round((((w.value ?? 50) - (w.min ?? 0)) / ((w.max ?? 100) - (w.min ?? 0) || 1)) * 100)));
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-readout-val" style="color:${color};">${w.value ?? 50}<span>${escapeHtml(w.unit ?? '%')}</span></div>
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
          return `        <div class="lcars-status-row">
          <span class="lcars-status-pill" style="background:${ic};"></span>
          <span class="lcars-status-name">${escapeHtml(item.label)}</span>
          <span class="lcars-status-val" style="color:${ic};">${escapeHtml(item.value)}</span>
        </div>`;
        })
        .join('\n');
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-status-list">\n${rowsHtml}\n      </div>
    </div>`;
    }

    case 'clock': {
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div class="lcars-clock-time" style="color:${color};">--:--:--</div>
        <div class="lcars-readout-sub" style="color:${secColor};">STARDATE 79421.4</div>
      </div>
    </div>`;
    }

    case 'cascade': {
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-cascade" style="color:${secColor};">47102 &nbsp; 98412 &nbsp; 00419 &nbsp; 62811<br/>11940 &nbsp; 38472 &nbsp; 71024 &nbsp; 55209</div>
    </div>`;
    }

    case 'schematic': {
      return `    <div class="lcars-panel" style="${posStyle}border-color:${color};">
      <div class="lcars-panel-head" style="background:${color};">${escapeHtml(w.label)}</div>
      <div class="lcars-readout-body">
        <div style="color:${secColor};font-size:1.1rem;letter-spacing:0.12em;">${escapeHtml(w.sublabel ?? 'SYSTEM SCHEMATIC')}</div>
      </div>
    </div>`;
    }

    case 'heading': {
      return `    <div class="lcars-heading" style="${posStyle}color:${color};text-align:${w.align ?? 'left'};">
      <div class="title">${escapeHtml(w.label)}</div>
      ${w.bodyText ? `<div class="sub">${escapeHtml(w.bodyText)}</div>` : ''}
    </div>`;
    }
  }
}

export function exportToStandaloneHtml(doc: LayoutDocument): string {
  const theme = LCARS_THEMES[doc.config.themeId];
  const widgetsHtml = doc.widgets.map((w) => renderWidgetHtml(w, doc.config.themeId)).join('\n');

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
      grid-template-columns: repeat(${doc.config.columns}, minmax(0, 1fr));
      grid-auto-rows: ${doc.config.rowHeight}px;
      gap: ${doc.config.gap}px;
      max-width: 1400px;
      margin: 0 auto;
    }
    .lcars-elbow { position: relative; overflow: hidden; }
    .lcars-elbow-cutout { position: absolute; background: var(--lcars-bg); }
    .lcars-elbow-label { position: absolute; color: #000; font-weight: 700; font-size: 1rem; letter-spacing: 0.06em; }
    .lcars-bar { display: flex; align-items: center; gap: 10px; }
    .lcars-bar-fill { flex: 1; height: 100%; }
    .lcars-bar-title { font-size: 1.45rem; font-weight: 700; white-space: nowrap; letter-spacing: 0.06em; }
    .lcars-bar-cap { width: 32px; height: 100%; }
    .lcars-cap { display: flex; align-items: flex-end; justify-content: flex-end; padding: 6px 12px; color: #000; font-weight: 700; }
    .lcars-btn { border: none; cursor: pointer; display: flex; align-items: flex-end; justify-content: space-between; padding: 8px 14px; color: #000; font-family: inherit; font-weight: 700; font-size: 1rem; letter-spacing: 0.05em; transition: filter 0.15s; }
    .lcars-btn:hover { filter: brightness(1.14); }
    .lcars-btn .code { font-family: 'JetBrains Mono', monospace; font-size: 0.72rem; opacity: 0.78; }
    .lcars-group { display: flex; gap: ${doc.config.gap}px; }
    .lcars-slider-box { border: 2px solid; border-radius: 12px; padding: 6px 12px; display: flex; flex-direction: column; justify-content: center; gap: 4px; background: #060608; }
    .lcars-slider-head { display: flex; justify-content: space-between; font-size: 0.9rem; font-weight: 600; }
    .lcars-toggle { border: 2px solid; border-radius: 999px; background: #060608; display: flex; align-items: center; justify-content: space-between; padding: 4px 6px 4px 16px; cursor: pointer; font-family: inherit; font-weight: 700; }
    .lcars-toggle-state { color: #000; padding: 4px 14px; border-radius: 999px; font-size: 0.85rem; }
    .lcars-panel { border: 2px solid; border-radius: 16px; overflow: hidden; display: flex; flex-direction: column; background: #050507; }
    .lcars-panel-head { color: #000; font-weight: 700; font-size: 0.9rem; padding: 3px 12px; letter-spacing: 0.08em; }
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
    .lcars-cascade { flex: 1; padding: 8px 12px; font-family: 'JetBrains Mono', monospace; font-size: 0.78rem; line-height: 1.5; }
    .lcars-heading { display: flex; flex-direction: column; justify-content: center; }
    .lcars-heading .title { font-size: 1.6rem; font-weight: 700; }
    .lcars-heading .sub { font-size: 0.85rem; opacity: 0.75; }
  </style>
</head>
<body>
  <main class="lcars-grid">
${widgetsHtml}
  </main>
  <script>
    document.querySelectorAll('.lcars-btn[data-active-color]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const isActive = btn.dataset.active === '1';
        btn.dataset.active = isActive ? '0' : '1';
        btn.style.background = isActive ? btn.dataset.color : btn.dataset.activeColor;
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

export function exportToLcardsYaml(doc: LayoutDocument): string {
  const theme = LCARS_THEMES[doc.config.themeId];
  const lines: string[] = [
    `# LCARdS / HA-LCARS Dashboard Configuration`,
    `# Generated by LCARdS Studio`,
    `title: "${doc.config.title}"`,
    `views:`,
    `  - title: "${doc.config.title}"`,
    `    path: lcars-console`,
    `    theme: "LCARS ${theme.name}"`,
    `    type: custom:grid-layout`,
    `    layout:`,
    `      grid-template-columns: repeat(${doc.config.columns}, 1fr)`,
    `      grid-auto-rows: ${doc.config.rowHeight}px`,
    `      grid-gap: ${doc.config.gap}px`,
    `    cards:`,
  ];

  for (const w of doc.widgets) {
    const colorHex = resolveColor(theme, w.color);
    const cardType =
      w.type === 'elbow'
        ? 'custom:lcards-elbow'
        : w.type === 'bar'
        ? 'custom:lcards-bar'
        : w.type === 'button' || w.type === 'button-group'
        ? 'custom:lcards-button'
        : w.type === 'slider'
        ? 'custom:lcards-slider'
        : w.type === 'toggle'
        ? 'custom:lcards-toggle'
        : w.type === 'gauge'
        ? 'custom:lcards-gauge'
        : w.type === 'bar-graph'
        ? 'custom:lcards-graph'
        : w.type === 'schematic'
        ? 'custom:lcards-msd'
        : w.type === 'cascade'
        ? 'custom:lcards-cascade'
        : 'custom:lcards-card';

    lines.push(`      - type: ${cardType}`);
    lines.push(`        name: "${w.label}"`);
    if (w.entityId) {
      lines.push(`        entity: ${w.entityId}`);
    }
    if (w.code) {
      lines.push(`        code: "${w.code}"`);
    }
    if (w.corner) {
      lines.push(`        corner: ${w.corner}`);
    }
    if (w.capStyle) {
      lines.push(`        cap_style: ${w.capStyle}`);
    }
    lines.push(`        color: "${colorHex}"`);
    lines.push(`        view_layout:`);
    lines.push(`          grid-column: "${w.col} / span ${w.colSpan}"`);
    lines.push(`          grid-row: "${w.row} / span ${w.rowSpan}"`);
  }

  return lines.join('\n');
}

export function parseLayoutJson(raw: string): LayoutDocument | null {
  try {
    const parsed = JSON.parse(raw) as Partial<LayoutDocument>;
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      !parsed.config ||
      !Array.isArray(parsed.widgets)
    ) {
      return null;
    }
    return parsed as LayoutDocument;
  } catch {
    return null;
  }
}
