import { useEffect, useRef, useState } from 'react';
import {
  DEMO_SNAPSHOT,
  isSnapshotStale,
  type DataSourceMode,
  type LiveData,
  type LiveDataError,
} from './bindings';

export type { DataSourceMode } from './bindings';

/**
 * Live data sources (Phase 6, §5.2).
 *
 * Three modes:
 * - **Demo** — the built-in static snapshot (`DEMO_SNAPSHOT`); no
 *   network, always fresh. This is what the editor shows and what
 *   Preview defaults to.
 * - **OpenSolarPi** — REST polling of the daemon's `/api/v1/metrics`
 *   endpoint (returns the `SiteSnapshot` JSON), every 1–2 s for local
 *   use. Unauthenticated on the LAN by design.
 * - **Home Assistant** — WebSocket to `/api/websocket` with a
 *   long-lived access token, subscribed to state changes.
 *
 * Settings live in localStorage (`lcards_studio_data_sources_v1`) —
 * never in the layout file, so a layout never carries a LAN URL or a
 * token with it.
 *
 * Browser security constraint (§5.2): when the Studio is opened over
 * HTTPS (e.g. the Vercel deployment), browsers block `fetch()` to a
 * LAN HTTP daemon (mixed content + Chrome Private Network Access).
 * Live preview against a LAN HTTP daemon therefore needs the Studio
 * running locally (or embedded under OpenSolarPi's origin), or TLS +
 * CORS (`Access-Control-Allow-Private-Network: true`) on the daemon.
 * `classifyFetchError` surfaces that as a clear in-UI hint instead of
 * a silent failure.
 */

export interface DataSourceSettings {
  mode: DataSourceMode;
  /** OpenSolarPi daemon base URL, e.g. http://192.168.1.50:8080 */
  opensolarpiBaseUrl: string;
  /** Home Assistant base URL, e.g. http://homeassistant.local:8123 */
  homeAssistantUrl: string;
  /** Home Assistant long-lived access token (localStorage only). */
  homeAssistantToken: string;
  /** OpenSolarPi poll interval in ms (1000–5000). */
  pollIntervalMs: number;
}

export const DATA_SOURCE_SETTINGS_KEY = 'lcards_studio_data_sources_v1';

export const DEFAULT_DATA_SOURCE_SETTINGS: DataSourceSettings = {
  mode: 'demo',
  opensolarpiBaseUrl: 'http://127.0.0.1:8080',
  homeAssistantUrl: 'http://homeassistant.local:8123',
  homeAssistantToken: '',
  pollIntervalMs: 2000,
};

export function loadDataSourceSettings(): DataSourceSettings {
  try {
    const raw = localStorage.getItem(DATA_SOURCE_SETTINGS_KEY);
    if (!raw) return { ...DEFAULT_DATA_SOURCE_SETTINGS };
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_DATA_SOURCE_SETTINGS };
    const p = parsed as Partial<DataSourceSettings>;
    return {
      ...DEFAULT_DATA_SOURCE_SETTINGS,
      ...p,
      mode: p.mode === 'opensolarpi' || p.mode === 'home-assistant' ? p.mode : 'demo',
      pollIntervalMs:
        typeof p.pollIntervalMs === 'number'
          ? Math.min(5000, Math.max(1000, p.pollIntervalMs))
          : DEFAULT_DATA_SOURCE_SETTINGS.pollIntervalMs,
    };
  } catch {
    return { ...DEFAULT_DATA_SOURCE_SETTINGS };
  }
}

export function saveDataSourceSettings(settings: DataSourceSettings): void {
  try {
    localStorage.setItem(DATA_SOURCE_SETTINGS_KEY, JSON.stringify(settings));
  } catch {
    // Storage full or blocked — settings just don't persist.
  }
}

/** True when an http:// URL would be blocked from an https:// page. */
export function isMixedContent(pageUrl: string, targetUrl: string): boolean {
  try {
    const page = new URL(pageUrl);
    const target = new URL(targetUrl);
    return page.protocol === 'https:' && target.protocol === 'http:';
  } catch {
    return false;
  }
}

/** Derive the WebSocket URL for a Home Assistant HTTP(S) base URL. */
export function homeAssistantWsUrl(baseUrl: string): string {
  const url = new URL(baseUrl.replace(/\/$/, ''));
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  url.pathname = '/api/websocket';
  return url.toString();
}

/** Classify a failed fetch into a hint the UI can explain. Browsers do
 *  not distinguish CORS from a dead host (both surface as TypeError),
 *  so both are reported as `network` with a message that names CORS
 *  explicitly. */
export function classifyFetchError(
  err: unknown,
  context: { mixedContent: boolean; httpStatus?: number },
): LiveDataError {
  if (context.mixedContent) {
    return {
      kind: 'mixed-content',
      message:
        'Mixed content blocked: this page is served over HTTPS, so the browser will not fetch a LAN http:// daemon. Run the Studio locally (npm run dev) or serve it under the OpenSolarPi origin — or enable TLS + CORS on the daemon.',
    };
  }
  if (err instanceof DOMException && err.name === 'AbortError') {
    return { kind: 'timeout', message: 'The daemon did not answer within 5 s.' };
  }
  if (context.httpStatus === 503) {
    return {
      kind: 'http',
      message: 'The daemon answered but is waiting for its first hardware poll (HTTP 503).',
    };
  }
  if (context.httpStatus != null) {
    return { kind: 'http', message: `The daemon answered with HTTP ${context.httpStatus}.` };
  }
  return {
    kind: 'network',
    message:
      'Could not reach the daemon — check the base URL, and that the daemon allows cross-origin requests (CORS). If the Studio is on HTTPS and the daemon is on HTTP, mixed content is the likely cause.',
  };
}

const FETCH_TIMEOUT_MS = 5000;

/** One poll of the OpenSolarPi daemon. Returns the `SiteSnapshot` JSON
 *  on success; throws a classified `LiveDataError` otherwise. */
export async function fetchOpenSolarPiSnapshot(
  baseUrl: string,
  pageUrl: string = typeof location !== 'undefined' ? location.href : 'http://localhost/',
): Promise<Record<string, unknown>> {
  const base = baseUrl.replace(/\/$/, '');
  if (isMixedContent(pageUrl, base)) {
    throw classifyFetchError(null, { mixedContent: true });
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const res = await fetch(`${base}/api/v1/metrics`, { signal: controller.signal });
    if (!res.ok) {
      throw classifyFetchError(null, { mixedContent: false, httpStatus: res.status });
    }
    const json: unknown = await res.json();
    if (!json || typeof json !== 'object' || Array.isArray(json)) {
      throw classifyFetchError(null, { mixedContent: false });
    }
    return json as Record<string, unknown>;
  } catch (err) {
    if (err && typeof err === 'object' && 'kind' in err) throw err;
    throw classifyFetchError(err, { mixedContent: false });
  } finally {
    clearTimeout(timer);
  }
}

const HA_RECONNECT_BASE_MS = 1000;
const HA_RECONNECT_MAX_MS = 30_000;

export interface HomeAssistantClientOptions {
  /** Initial reconnect delay in ms (doubles per attempt up to reconnectMaxMs). */
  reconnectBaseMs?: number;
  /** Cap on exponential reconnect backoff in ms. */
  reconnectMaxMs?: number;
}

/** Minimal Home Assistant WebSocket client: auth with a long-lived
 *  token, one `get_states` snapshot, then `state_changed` events.
 *  Entity states arrive as a flat map (entity id → state string).
 *  Reconnects with bounded exponential backoff on unexpected socket
 *  closes (e.g. HA restart), stopping on `disconnect()` or `auth_invalid`. */
export class HomeAssistantClient {
  private ws: WebSocket | null = null;
  private nextId = 1;
  private closed = false;
  private authFailed = false;
  private reconnectAttempts = 0;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private readonly reconnectBaseMs: number;
  private readonly reconnectMaxMs: number;

  constructor(
    private readonly baseUrl: string,
    private readonly token: string,
    private readonly onStates: (states: Record<string, unknown>) => void,
    private readonly onError: (error: LiveDataError) => void,
    options: HomeAssistantClientOptions = {},
  ) {
    this.reconnectBaseMs = options.reconnectBaseMs ?? HA_RECONNECT_BASE_MS;
    this.reconnectMaxMs = options.reconnectMaxMs ?? HA_RECONNECT_MAX_MS;
  }

  connect(): void {
    this.closed = false;
    this.authFailed = false;
    this.reconnectAttempts = 0;
    this.clearReconnectTimer();
    this.openSocket();
  }

  private openSocket(): void {
    if (this.closed || this.authFailed) return;
    if (isMixedContent(
      typeof location !== 'undefined' ? location.href : 'http://localhost/',
      this.baseUrl,
    )) {
      this.onError({
        kind: 'mixed-content',
        message:
          'Mixed content blocked: this page is served over HTTPS, so the browser will not open a ws:// connection to a LAN http:// Home Assistant. Run the Studio locally or use wss://.',
      });
      return;
    }
    let ws: WebSocket;
    try {
      ws = new WebSocket(homeAssistantWsUrl(this.baseUrl));
    } catch {
      this.onError({
        kind: 'network',
        message: 'Could not open a WebSocket to Home Assistant — check the base URL.',
      });
      return;
    }
    this.ws = ws;
    let hadError = false;
    const states: Record<string, unknown> = {};
    ws.addEventListener('message', (event) => {
      if (this.closed || this.ws !== ws) return;
      let msg: unknown;
      try {
        msg = JSON.parse(String(event.data));
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      const m = msg as Record<string, unknown>;
      if (m.type === 'auth_required') {
        ws.send(JSON.stringify({ type: 'auth', access_token: this.token }));
        return;
      }
      if (m.type === 'auth_invalid') {
        this.authFailed = true;
        this.clearReconnectTimer();
        this.onError({
          kind: 'auth',
          message: 'Home Assistant rejected the token (auth_invalid). Check the long-lived access token in Data Sources.',
        });
        ws.close();
        return;
      }
      if (m.type === 'auth_ok') {
        this.reconnectAttempts = 0;
        ws.send(JSON.stringify({ id: this.nextId++, type: 'get_states' }));
        ws.send(JSON.stringify({ id: this.nextId++, type: 'subscribe_events', event_type: 'state_changed' }));
        return;
      }
      if (m.type === 'result' && Array.isArray(m.result)) {
        for (const s of m.result as Array<Record<string, unknown>>) {
          if (typeof s.entity_id === 'string') states[s.entity_id] = s.state;
        }
        this.onStates({ ...states });
        return;
      }
      if (m.type === 'event') {
        const ev = m.event as Record<string, unknown> | undefined;
        const data = ev?.data as Record<string, unknown> | undefined;
        const entityId = data?.entity_id;
        const newState = data?.new_state as Record<string, unknown> | undefined;
        if (typeof entityId === 'string' && newState) {
          states[entityId] = newState.state;
          this.onStates({ ...states });
        }
      }
    });
    ws.addEventListener('error', () => {
      if (this.closed || this.ws !== ws) return;
      hadError = true;
      this.onError({
        kind: 'network',
        message:
          'Could not reach Home Assistant — check the base URL, and that the token is a valid long-lived access token.',
      });
    });
    ws.addEventListener('close', () => {
      if (this.ws !== ws) return;
      this.ws = null;
      if (this.closed || this.authFailed) return;
      if (!hadError) {
        this.onError({
          kind: 'network',
          message: 'Home Assistant WebSocket disconnected — reconnecting…',
        });
      }
      this.scheduleReconnect();
    });
  }

  private scheduleReconnect(): void {
    this.clearReconnectTimer();
    const delay = Math.min(
      this.reconnectMaxMs,
      this.reconnectBaseMs * Math.pow(2, this.reconnectAttempts),
    );
    this.reconnectAttempts += 1;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.openSocket();
    }, delay);
  }

  private clearReconnectTimer(): void {
    if (this.reconnectTimer !== null) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
  }

  disconnect(): void {
    this.closed = true;
    this.clearReconnectTimer();
    const current = this.ws;
    this.ws = null;
    try {
      current?.close();
    } catch {
      // Already closed.
    }
  }
}

/** Live-data hook for the Studio. `enabled` gates the network: the
 *  editor never polls (it shows demo values with a marker); Live
 *  Preview polls/subscribes. Demo mode returns the static snapshot
 *  with status 'demo' and never touches the network. */
export function useLiveData(
  settings: DataSourceSettings,
  enabled: boolean,
): LiveData {
  const [live, setLive] = useState<LiveData>(() => ({
    mode: settings.mode,
    snapshot: settings.mode === 'demo' ? DEMO_SNAPSHOT : null,
    fetchedAt: settings.mode === 'demo' ? Date.now() : null,
    status: settings.mode === 'demo' ? 'demo' : 'idle',
  }));
  const settingsRef = useRef(settings);
  settingsRef.current = settings;

  useEffect(() => {
    if (!enabled) return;
    const s = settingsRef.current;
    if (s.mode === 'demo') {
      setLive({
        mode: 'demo',
        snapshot: DEMO_SNAPSHOT,
        fetchedAt: Date.now(),
        status: 'demo',
      });
      return;
    }

    if (s.mode === 'opensolarpi') {
      let cancelled = false;
      let lastGood: { snapshot: Record<string, unknown>; at: number } | null = null;
      const poll = async () => {
        try {
          const snapshot = await fetchOpenSolarPiSnapshot(s.opensolarpiBaseUrl);
          if (cancelled) return;
          lastGood = { snapshot, at: Date.now() };
          setLive({ mode: 'opensolarpi', snapshot, fetchedAt: lastGood.at, status: 'live' });
        } catch (err) {
          if (cancelled) return;
          const error = err as LiveDataError;
          // Keep the last good snapshot on screen but mark it stale —
          // never present a frozen number as live (§5.1).
          setLive({
            mode: 'opensolarpi',
            snapshot: lastGood?.snapshot ?? null,
            fetchedAt: lastGood?.at ?? null,
            status: 'error',
            error,
          });
        }
      };
      void poll();
      const timer = window.setInterval(() => void poll(), s.pollIntervalMs);
      // Freshness ticker: a live snapshot goes stale if polls stop
      // answering (the poller above keeps `lastGood`, so a missed poll
      // must flip the status even before the next error surfaces).
      const staleTimer = window.setInterval(() => {
        setLive((prev) => {
          if (prev.mode !== 'opensolarpi' || prev.status !== 'live') return prev;
          return isSnapshotStale(prev) ? { ...prev, status: 'stale' } : prev;
        });
      }, 1000);
      return () => {
        cancelled = true;
        window.clearInterval(timer);
        window.clearInterval(staleTimer);
      };
    }

    // Home Assistant (WebSocket).
    const client = new HomeAssistantClient(
      s.homeAssistantUrl,
      s.homeAssistantToken,
      (snapshot) => {
        setLive({ mode: 'home-assistant', snapshot, fetchedAt: Date.now(), status: 'live' });
      },
      (error) => {
        setLive((prev) => ({
          mode: 'home-assistant',
          snapshot: prev.snapshot,
          fetchedAt: prev.fetchedAt,
          status: 'error',
          error,
        }));
      },
    );
    client.connect();
    const staleTimer = window.setInterval(() => {
      setLive((prev) => {
        if (prev.mode !== 'home-assistant' || prev.status !== 'live') return prev;
        return isSnapshotStale(prev) ? { ...prev, status: 'stale' } : prev;
      });
    }, 1000);
    return () => {
      client.disconnect();
      window.clearInterval(staleTimer);
    };
  }, [enabled, settings.mode, settings.opensolarpiBaseUrl, settings.homeAssistantUrl, settings.homeAssistantToken, settings.pollIntervalMs]);

  return live;
}
