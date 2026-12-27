import type { LayoutDocument, LcarsThemePalette } from '../../types/lcars';

/**
 * Standalone HTML export stylesheet and interactive runtime script.
 */
export function buildStandaloneCss(doc: LayoutDocument, theme: LcarsThemePalette): string {
  return `    :root {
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
    }`;
}

export const STANDALONE_HTML_SCRIPT = `    // True two-arc elbows (Phase 2, §3.2): the SVG paths above are generated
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
    setInterval(tickClock, 1000);`;
