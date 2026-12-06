import React, { useMemo, useRef, useState } from 'react';
import { AlertTriangle, Check, Copy, Download, Upload, X } from 'lucide-react';
import { LayoutDocument } from '../../types/lcars';
import { resolveTheme } from '../../data/themes';
import {
  getLayoutReadabilityIssues,
  getThemeContrastIssues,
} from '../../utils/typography';
import {
  LayoutImportError,
  exportToLcardsYaml,
  exportToStandaloneHtml,
  parseLayoutJson,
} from '../../utils/exporters';
import {
  exportToOpenSolarPi,
  getOpenSolarPiWarnings,
  summarizeOpenSolarPiExport,
} from '../../utils/openSolarPiExport';
import { layoutFileName } from '../../utils/layoutStore';

interface ExportModalProps {
  document: LayoutDocument;
  onClose: () => void;
  onImportDocument: (doc: LayoutDocument) => void;
}

type ExportTab = 'html' | 'yaml' | 'json' | 'opensolarpi';

export const ExportModal: React.FC<ExportModalProps> = ({
  document,
  onClose,
  onImportDocument,
}) => {
  const [tab, setTab] = useState<ExportTab>('html');
  const [copied, setCopied] = useState(false);
  const [jsonInput, setJsonInput] = useState(() => JSON.stringify(document, null, 2));
  const [importError, setImportError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const code = useMemo(() => {
    if (tab === 'html') return exportToStandaloneHtml(document);
    if (tab === 'yaml') return exportToLcardsYaml(document);
    if (tab === 'opensolarpi')
      return JSON.stringify(exportToOpenSolarPi(document), null, 2);
    return jsonInput;
  }, [tab, document, jsonInput]);

  // OpenSolarPi mapping report (§6.2): which widgets the PWA renderer
  // can draw, which are frame chrome, and which have no component yet.
  // Warnings only — unmapped widgets still ship in the export.
  const openSolarPiWarnings = useMemo(
    () => getOpenSolarPiWarnings(document),
    [document]
  );
  const openSolarPiSummary = useMemo(
    () => summarizeOpenSolarPiExport(document),
    [document]
  );

  // Readability report (§4.1): warnings only, never blocking.
  const readabilityIssues = useMemo(
    () => getLayoutReadabilityIssues(document.widgets),
    [document.widgets]
  );
  const contrastIssues = useMemo(
    () => getThemeContrastIssues(resolveTheme(document.config)),
    [document.config]
  );

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Fallback ignored
    }
  };

  const handleDownload = () => {
    const ext =
      tab === 'html'
        ? 'html'
        : tab === 'yaml'
          ? 'yaml'
          : tab === 'opensolarpi'
            ? 'opensolarpi.json'
            : 'lcars.json';
    const mime =
      tab === 'html'
        ? 'text/html'
        : tab === 'yaml'
          ? 'text/yaml'
          : 'application/json';
    const slug = document.config.title
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || 'lcars-layout';

    const blob = new Blob([code], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = window.document.createElement('a');
    a.href = url;
    // JSON saves as .lcars.json (§4.4) — the full document, hidden widgets
    // included; HTML/YAML/OpenSolarPi exports omit hidden widgets.
    // The OpenSolarPi export keeps its own extension so the daemon's file
    // store can tell it apart from a plain save.
    a.download =
      tab === 'json'
        ? layoutFileName(document)
        : tab === 'opensolarpi'
          ? `${slug}.opensolarpi.json`
          : `${slug}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportJson = () => {
    try {
      const parsed = parseLayoutJson(jsonInput);
      setImportError(null);
      onImportDocument(parsed);
      onClose();
    } catch (err) {
      if (err instanceof LayoutImportError) {
        const detail =
          err.issues.length > 0
            ? err.issues.slice(0, 5).join('; ') +
              (err.issues.length > 5 ? ` (+${err.issues.length - 5} more)` : '')
            : err.message;
        setImportError(`Invalid layout: ${detail}`);
      } else {
        setImportError('Invalid layout JSON.');
      }
    }
  };

  // File import: read a .lcars.json into the textarea and let the
  // existing Apply path validate it — a bad file shows the same error
  // message instead of applying. The paste path is untouched.
  const handleImportFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      setJsonInput(await file.text());
      setImportError(null);
    } catch {
      setImportError('Could not read that file.');
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-3xl bg-[#111318] border border-[#262B38] rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#222632] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100">Export &amp; Import Layout</h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Download standalone HTML/CSS, LCARdS Home Assistant YAML, an OpenSolarPi
              layout, or edit raw JSON.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close export modal"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-[#1E222E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 border-b border-[#222632] flex items-center justify-between gap-4">
          <div className="flex items-center gap-1">
            {(
              [
                { id: 'html', label: 'HTML + CSS' },
                { id: 'yaml', label: 'LCARdS YAML' },
                { id: 'opensolarpi', label: 'OpenSolarPi' },
                { id: 'json', label: 'JSON Save / Import' },
              ] as { id: ExportTab; label: string }[]
            ).map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  setTab(item.id);
                  if (item.id === 'json') {
                    setJsonInput(JSON.stringify(document, null, 2));
                    setImportError(null);
                  }
                }}
                className={`px-3.5 py-2 text-xs font-medium border-b-2 transition-colors whitespace-nowrap ${
                  tab === item.id
                    ? 'border-[#FF9900] text-white'
                    : 'border-transparent text-neutral-400 hover:text-neutral-200'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 pb-2">
            <button
              type="button"
              onClick={handleCopy}
              className="px-3 py-1.5 text-xs font-medium text-neutral-200 bg-[#1A1E28] border border-[#2A3040] rounded-md hover:bg-[#232836] inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button
              type="button"
              onClick={handleDownload}
              className="px-3 py-1.5 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110 inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              <Download className="w-3.5 h-3.5" />
              Download
            </button>
          </div>
        </div>

        <div className="flex-1 min-h-0 p-4 overflow-hidden flex flex-col">
          {/* Readability report */}
          <div className="mb-3 rounded-lg border border-[#232836] bg-[#090B0F] px-3.5 py-2.5 max-h-40 overflow-y-auto shrink-0">
            <h3 className="text-xs font-semibold text-neutral-200 mb-1">
              Readability report
            </h3>
            {readabilityIssues.length === 0 && contrastIssues.length === 0 ? (
              <p className="text-xs text-emerald-400">
                No readability issues — every label is ≥ 16px and every sublabel ≥ 14px.
              </p>
            ) : (
              <ul className="space-y-1">
                {readabilityIssues.map((issue, idx) => (
                  <li
                    key={`${issue.widgetId}-${issue.role}-${idx}`}
                    className={`text-xs leading-relaxed ${
                      issue.severity === 'below-minimum' ? 'text-red-400' : 'text-amber-400'
                    }`}
                  >
                    <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                    {issue.widgetLabel} — {issue.message}
                  </li>
                ))}
                {contrastIssues.map((issue) => (
                  <li key={issue.token} className="text-xs text-amber-400 leading-relaxed">
                    <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                    Theme: {issue.message}
                  </li>
                ))}
              </ul>
            )}
            <p className="text-[11px] text-neutral-500 mt-1.5">
              Warnings only — sizes are freely adjustable and nothing here blocks export.
            </p>
          </div>

          {tab === 'json' ? (
            <>
              <textarea
                value={jsonInput}
                onChange={(e) => setJsonInput(e.target.value)}
                spellCheck={false}
                className="flex-1 w-full bg-[#090B0F] border border-[#232836] rounded-lg p-3.5 font-code text-xs text-neutral-200 resize-none focus:outline-none focus:border-[#FF9900]"
              />
              {importError && <p className="text-xs text-red-400 mt-2">{importError}</p>}
              <p className="text-[11px] text-neutral-500 mt-2 leading-relaxed">
                The JSON save is the full document — hidden widgets are kept here. Download it as
                a <span className="font-code text-neutral-400">.lcars.json</span> file to keep the
                layout in a repo, and load it back from Layouts → Load File.
              </p>
              <div className="mt-3 flex justify-end gap-2">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".lcars.json,application/json"
                  className="hidden"
                  aria-label="Choose a layout JSON file to import"
                  onChange={(e) => {
                    void handleImportFile(e.target.files?.[0]);
                    // Reset so the same file can be picked again.
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="px-4 py-2 text-xs font-semibold text-neutral-200 bg-[#1A1E28] border border-[#2A3040] rounded-md hover:bg-[#232836] inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Import file…
                </button>
                <button
                  type="button"
                  onClick={handleImportJson}
                  className="px-4 py-2 text-xs font-semibold text-black bg-[#99CCFF] rounded-md hover:brightness-110 inline-flex items-center gap-1.5"
                >
                  <Upload className="w-3.5 h-3.5" />
                  Apply JSON to Canvas
                </button>
              </div>
            </>
          ) : (
            <>
              {tab === 'opensolarpi' && (
                <div className="mb-3 rounded-lg border border-[#232836] bg-[#090B0F] px-3.5 py-2.5 max-h-40 overflow-y-auto shrink-0">
                  <h3 className="text-xs font-semibold text-neutral-200 mb-1">
                    OpenSolarPi mapping — {openSolarPiSummary.mapped} rendered,{' '}
                    {openSolarPiSummary.chrome} frame, {openSolarPiSummary.unmapped}{' '}
                    unmapped
                  </h3>
                  {openSolarPiWarnings.length === 0 ? (
                    <p className="text-xs text-emerald-400">
                      Every widget maps to an OpenSolarPi component or frame chrome.
                    </p>
                  ) : (
                    <ul className="space-y-1">
                      {openSolarPiWarnings.map((warning) => (
                        <li
                          key={warning.widgetId}
                          className="text-xs leading-relaxed text-amber-400"
                        >
                          <AlertTriangle className="w-3 h-3 inline mr-1 -mt-0.5" />
                          {warning.widgetLabel} ({warning.widgetType}) — {warning.reason}
                        </li>
                      ))}
                    </ul>
                  )}
                  <p className="text-[11px] text-neutral-500 mt-1.5">
                    Warnings only — unmapped widgets still ship in the export with
                    their demo values and bindings, so the OpenSolarPi renderer can
                    pick them up once it implements them. Hidden widgets are omitted.
                  </p>
                </div>
              )}
              <pre className="flex-1 overflow-auto bg-[#090B0F] border border-[#232836] rounded-lg p-3.5 font-code text-xs text-neutral-200 leading-relaxed select-all">
                <code>{code}</code>
              </pre>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
