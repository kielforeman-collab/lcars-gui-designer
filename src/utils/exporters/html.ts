import { resolveTheme } from '../../data/themes';
import type { LayoutDocument } from '../../types/lcars';
import { groupFrameRect } from '../groups';
import { STANDALONE_HTML_SCRIPT, buildStandaloneCss } from './htmlStyles';
import { renderWidgetHtml } from './htmlWidgets';
import { escapeHtml, withSubGridAttr } from './shared';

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
${buildStandaloneCss(doc, theme)}
  </style>
</head>
<body>
  <main class="lcars-grid">
${widgetsHtml}
  </main>
  <script>
${STANDALONE_HTML_SCRIPT}
  </script>
</body>
</html>`;
}
