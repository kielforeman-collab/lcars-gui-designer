import React, { useState } from 'react';
import { AlertTriangle, Database, X } from 'lucide-react';
import {
  DEFAULT_DATA_SOURCE_SETTINGS,
  isMixedContent,
  type DataSourceMode,
  type DataSourceSettings,
} from '../../utils/dataSources';

interface DataSourceModalProps {
  settings: DataSourceSettings;
  onChange: (next: DataSourceSettings) => void;
  onClose: () => void;
}

const MODE_OPTIONS: { value: DataSourceMode; label: string; hint: string }[] = [
  {
    value: 'demo',
    label: 'Demo data',
    hint: 'Static midday values — PV 10.40 kW, battery 75%, generator standby. Always available.',
  },
  {
    value: 'opensolarpi',
    label: 'OpenSolarPi',
    hint: 'Polls the OpenSolarPi daemon REST API (/api/v1/metrics) every few seconds. OpenSolarPi first.',
  },
  {
    value: 'home-assistant',
    label: 'Home Assistant',
    hint: 'Connects to Home Assistant over WebSocket and subscribes to entity state changes.',
  },
];

/**
 * Live data settings (§5.2, Phase 6). Stored in localStorage only —
 * never in the layout file, so a shared layout never leaks a host URL
 * or a token. The Home Assistant token is a long-lived access token
 * (Profile → Long-Lived Access Tokens); it is stored locally and only
 * ever sent to the configured Home Assistant host.
 */
export const DataSourceModal: React.FC<DataSourceModalProps> = ({
  settings,
  onChange,
  onClose,
}) => {
  const [draft, setDraft] = useState<DataSourceSettings>(settings);
  const mixed = isMixedContent(window.location.href, draft.opensolarpiBaseUrl);

  const save = () => {
    onChange(draft);
    onClose();
  };

  const inputCls =
    'w-full bg-[#0A0C10] border border-[#252A36] rounded-md px-2.5 py-1.5 text-xs text-neutral-100 font-code focus:outline-none focus:border-[#FF9900]';
  const labelCls = 'block text-[11px] font-medium text-neutral-400 mb-1';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#111318] border border-[#262B38] rounded-xl shadow-2xl flex flex-col max-h-[85vh] overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#222632] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100 inline-flex items-center gap-2">
              <Database className="w-4 h-4 text-[#FF9900]" />
              Live Data Sources
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              Where Live Preview gets its values. Settings live in this
              browser only — never in the layout file.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close live data settings"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-[#1E222E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-4 space-y-4 overflow-y-auto">
          <div>
            <span className={labelCls}>Preview source</span>
            <div className="space-y-1.5">
              {MODE_OPTIONS.map((opt) => (
                <label
                  key={opt.value}
                  className={`flex items-start gap-2.5 rounded-md border px-3 py-2 cursor-pointer transition-colors ${
                    draft.mode === opt.value
                      ? 'border-[#FF9900] bg-[#1D2230]'
                      : 'border-[#252A36] hover:border-[#3A4152]'
                  }`}
                >
                  <input
                    type="radio"
                    name="data-source-mode"
                    value={opt.value}
                    checked={draft.mode === opt.value}
                    onChange={() => setDraft({ ...draft, mode: opt.value })}
                    className="mt-0.5 accent-[#FF9900]"
                  />
                  <span>
                    <span className="block text-xs font-medium text-neutral-100">
                      {opt.label}
                    </span>
                    <span className="block text-[11px] text-neutral-500 leading-relaxed">
                      {opt.hint}
                    </span>
                  </span>
                </label>
              ))}
            </div>
          </div>

          {draft.mode === 'opensolarpi' && (
            <>
              <div>
                <label htmlFor="osp-base-url" className={labelCls}>
                  Daemon base URL
                </label>
                <input
                  id="osp-base-url"
                  type="text"
                  value={draft.opensolarpiBaseUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, opensolarpiBaseUrl: e.target.value })
                  }
                  placeholder="http://127.0.0.1:8080"
                  className={inputCls}
                />
                <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                  The daemon serves <span className="font-code">/api/v1/metrics</span> on
                  port 8080 by default. Localhost works from this browser tab.
                </p>
                {mixed && (
                  <p className="text-[11px] text-amber-400/90 mt-1 leading-relaxed inline-flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>
                      This Studio page is served over HTTPS, but the daemon
                      URL is HTTP — the browser will block the request
                      (mixed content). Serve Studio over HTTP, or reach the
                      daemon through an HTTPS proxy.
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="osp-poll" className={labelCls}>
                  Poll interval (ms, 1000–5000)
                </label>
                <input
                  id="osp-poll"
                  type="number"
                  min={1000}
                  max={5000}
                  step={500}
                  value={draft.pollIntervalMs}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setDraft({ ...draft, pollIntervalMs: v });
                    }
                  }}
                  className={inputCls}
                />
              </div>
            </>
          )}

          {draft.mode === 'home-assistant' && (
            <>
              <div>
                <label htmlFor="ha-url" className={labelCls}>
                  Home Assistant URL
                </label>
                <input
                  id="ha-url"
                  type="text"
                  value={draft.homeAssistantUrl}
                  onChange={(e) =>
                    setDraft({ ...draft, homeAssistantUrl: e.target.value })
                  }
                  placeholder="http://homeassistant.local:8123"
                  className={inputCls}
                />
                {isMixedContent(window.location.href, draft.homeAssistantUrl) && (
                  <p className="text-[11px] text-amber-400/90 mt-1 leading-relaxed inline-flex items-start gap-1.5">
                    <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-px" />
                    <span>
                      This Studio page is served over HTTPS, but the Home
                      Assistant URL is HTTP — the browser will block the
                      connection (mixed content). Serve Studio over HTTP, or
                      reach Home Assistant over HTTPS.
                    </span>
                  </p>
                )}
              </div>
              <div>
                <label htmlFor="ha-token" className={labelCls}>
                  Long-lived access token
                </label>
                <input
                  id="ha-token"
                  type="password"
                  value={draft.homeAssistantToken}
                  onChange={(e) =>
                    setDraft({ ...draft, homeAssistantToken: e.target.value })
                  }
                  placeholder="Paste from Profile → Long-Lived Access Tokens"
                  autoComplete="off"
                  className={inputCls}
                />
                <p className="text-[11px] text-neutral-500 mt-1 leading-relaxed">
                  Stored in this browser only, sent only to the URL above.
                  Create one in Home Assistant under your Profile.
                </p>
              </div>
            </>
          )}

          <p className="text-[11px] text-neutral-500 leading-relaxed">
            A bound widget with no live connection shows its demo value
            with a DEMO marker in the editor and — in preview — never a
            frozen number. Values older than 5 seconds count as stale.
          </p>
        </div>

        <div className="px-5 py-3 border-t border-[#222632] flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => setDraft(DEFAULT_DATA_SOURCE_SETTINGS)}
            className="px-3 py-1.5 text-xs text-neutral-400 hover:text-white rounded-md hover:bg-[#1E222E]"
          >
            Reset to defaults
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-1.5 text-xs text-neutral-300 hover:text-white rounded-md hover:bg-[#1E222E]"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={save}
              className="px-4 py-1.5 text-xs font-semibold text-black bg-[#FF9900] rounded-md hover:brightness-110"
            >
              Save
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
