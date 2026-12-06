import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_SOURCE_SETTINGS_KEY,
  DEFAULT_DATA_SOURCE_SETTINGS,
  HomeAssistantClient,
  classifyFetchError,
  fetchOpenSolarPiSnapshot,
  homeAssistantWsUrl,
  isMixedContent,
  loadDataSourceSettings,
  saveDataSourceSettings,
  type DataSourceSettings,
} from './dataSources';

/**
 * Phase 6 (§5.2): data-source settings persistence, mixed-content
 * detection, Home Assistant WebSocket URL derivation, fetch-error
 * classification, and the OpenSolarPi poll.
 */

function installLocalStorageStub() {
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => store.clear(),
  });
  return store;
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('load/saveDataSourceSettings', () => {
  it('returns defaults when nothing is stored', () => {
    installLocalStorageStub();
    expect(loadDataSourceSettings()).toEqual(DEFAULT_DATA_SOURCE_SETTINGS);
  });

  it('round-trips settings and clamps the poll interval', () => {
    const store = installLocalStorageStub();
    const settings: DataSourceSettings = {
      mode: 'opensolarpi',
      opensolarpiBaseUrl: 'http://192.168.1.50:8080',
      homeAssistantUrl: 'http://homeassistant.local:8123',
      homeAssistantToken: 'secret-token',
      pollIntervalMs: 9999,
    };
    saveDataSourceSettings(settings);
    expect(store.get(DATA_SOURCE_SETTINGS_KEY)).toContain('192.168.1.50');
    const loaded = loadDataSourceSettings();
    expect(loaded.mode).toBe('opensolarpi');
    expect(loaded.homeAssistantToken).toBe('secret-token');
    expect(loaded.pollIntervalMs).toBe(5000);
  });

  it('falls back to demo for an unknown mode and to defaults for garbage', () => {
    const store = installLocalStorageStub();
    store.set(DATA_SOURCE_SETTINGS_KEY, JSON.stringify({ mode: 'warp-core', pollIntervalMs: 50 }));
    const loaded = loadDataSourceSettings();
    expect(loaded.mode).toBe('demo');
    expect(loaded.pollIntervalMs).toBe(1000);

    store.set(DATA_SOURCE_SETTINGS_KEY, '{not json');
    expect(loadDataSourceSettings()).toEqual(DEFAULT_DATA_SOURCE_SETTINGS);
  });
});

describe('isMixedContent', () => {
  it('flags an http:// target from an https:// page only', () => {
    expect(isMixedContent('https://lcars-gui-designer.vercel.app/', 'http://127.0.0.1:8080')).toBe(true);
    expect(isMixedContent('http://localhost:3000/', 'http://127.0.0.1:8080')).toBe(false);
    expect(isMixedContent('https://example.com/', 'https://example.com/')).toBe(false);
    expect(isMixedContent('not a url', 'http://127.0.0.1:8080')).toBe(false);
  });
});

describe('homeAssistantWsUrl', () => {
  it('derives ws/wss + /api/websocket and strips a trailing slash', () => {
    expect(homeAssistantWsUrl('http://homeassistant.local:8123')).toBe(
      'ws://homeassistant.local:8123/api/websocket',
    );
    expect(homeAssistantWsUrl('https://ha.example.com:8123/')).toBe(
      'wss://ha.example.com:8123/api/websocket',
    );
  });
});

describe('classifyFetchError', () => {
  it('names mixed content, timeouts, 503, HTTP errors and network failures', () => {
    expect(classifyFetchError(null, { mixedContent: true }).kind).toBe('mixed-content');
    expect(classifyFetchError(null, { mixedContent: true }).message).toMatch(/Mixed content/);

    const abort = new DOMException('aborted', 'AbortError');
    expect(classifyFetchError(abort, { mixedContent: false }).kind).toBe('timeout');

    const waiting = classifyFetchError(null, { mixedContent: false, httpStatus: 503 });
    expect(waiting.kind).toBe('http');
    expect(waiting.message).toMatch(/first hardware poll/);

    expect(classifyFetchError(null, { mixedContent: false, httpStatus: 500 }).kind).toBe('http');
    expect(classifyFetchError(new TypeError('failed'), { mixedContent: false }).kind).toBe('network');
  });
});

describe('fetchOpenSolarPiSnapshot', () => {
  it('refuses mixed content before any fetch', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);
    await expect(
      fetchOpenSolarPiSnapshot('http://127.0.0.1:8080', 'https://lcars-gui-designer.vercel.app/'),
    ).rejects.toMatchObject({ kind: 'mixed-content' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('returns the snapshot JSON on success', async () => {
    const snapshot = { totals: { pv_power_w: 10400 } };
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => snapshot,
      }),
    );
    const result = await fetchOpenSolarPiSnapshot('http://127.0.0.1:8080', 'http://localhost:3000/');
    expect(result).toEqual(snapshot);
  });

  it('classifies a 503 as the daemon waiting for its first poll', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValue({ ok: false, status: 503, json: async () => ({}) }),
    );
    await expect(
      fetchOpenSolarPiSnapshot('http://127.0.0.1:8080', 'http://localhost:3000/'),
    ).rejects.toMatchObject({ kind: 'http', message: expect.stringMatching(/first hardware poll/) });
  });

  it('classifies a dead host as a network error naming CORS', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));
    await expect(
      fetchOpenSolarPiSnapshot('http://127.0.0.1:8080', 'http://localhost:3000/'),
    ).rejects.toMatchObject({ kind: 'network', message: expect.stringMatching(/CORS/) });
  });
});

class FakeWebSocket {
  static instances: FakeWebSocket[] = [];
  readonly url: string;
  readonly sent: string[] = [];
  closed = false;
  private listeners = new Map<string, Array<(event: { data?: string }) => void>>();

  constructor(url: string) {
    this.url = url;
    FakeWebSocket.instances.push(this);
  }

  addEventListener(type: string, cb: (event: { data?: string }) => void): void {
    const list = this.listeners.get(type) ?? [];
    list.push(cb);
    this.listeners.set(type, list);
  }

  send(payload: string): void {
    this.sent.push(payload);
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.emit('close');
  }

  emit(type: string, event: { data?: string } = {}): void {
    for (const cb of this.listeners.get(type) ?? []) {
      cb(event);
    }
  }
}

describe('HomeAssistantClient', () => {
  afterEach(() => {
    FakeWebSocket.instances = [];
    vi.useRealTimers();
  });

  it('authenticates, loads initial states, and applies state_changed events', () => {
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const onStates = vi.fn();
    const onError = vi.fn();
    const client = new HomeAssistantClient('http://ha.local:8123', 'tok-123', onStates, onError);

    client.connect();
    expect(FakeWebSocket.instances).toHaveLength(1);
    const ws = FakeWebSocket.instances[0];
    expect(ws.url).toBe('ws://ha.local:8123/api/websocket');

    ws.emit('message', { data: JSON.stringify({ type: 'auth_required' }) });
    expect(JSON.parse(ws.sent[0])).toEqual({ type: 'auth', access_token: 'tok-123' });

    ws.emit('message', { data: JSON.stringify({ type: 'auth_ok' }) });
    expect(JSON.parse(ws.sent[1])).toMatchObject({ type: 'get_states' });
    expect(JSON.parse(ws.sent[2])).toMatchObject({ type: 'subscribe_events', event_type: 'state_changed' });

    ws.emit('message', {
      data: JSON.stringify({
        type: 'result',
        result: [{ entity_id: 'sensor.battery_soc', state: '82' }],
      }),
    });
    expect(onStates).toHaveBeenLastCalledWith({ 'sensor.battery_soc': '82' });

    ws.emit('message', {
      data: JSON.stringify({
        type: 'event',
        event: { data: { entity_id: 'sensor.battery_soc', new_state: { state: '85' } } },
      }),
    });
    expect(onStates).toHaveBeenLastCalledWith({ 'sensor.battery_soc': '85' });
    expect(onError).not.toHaveBeenCalled();

    client.disconnect();
  });

  it('reconnects with bounded exponential backoff on unexpected close and resets on auth_ok', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const onStates = vi.fn();
    const onError = vi.fn();
    const client = new HomeAssistantClient('http://ha.local:8123', 'tok', onStates, onError, {
      reconnectBaseMs: 1000,
      reconnectMaxMs: 4000,
    });

    client.connect();
    expect(FakeWebSocket.instances).toHaveLength(1);

    // 1st unexpected close -> reports disconnect error and schedules 1s reconnect
    FakeWebSocket.instances[0].emit('close');
    expect(onError).toHaveBeenCalledWith(
      expect.objectContaining({ kind: 'network', message: expect.stringMatching(/disconnected/i) }),
    );
    vi.advanceTimersByTime(999);
    expect(FakeWebSocket.instances).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(FakeWebSocket.instances).toHaveLength(2);

    // 2nd close -> 2s backoff
    FakeWebSocket.instances[1].emit('close');
    vi.advanceTimersByTime(1999);
    expect(FakeWebSocket.instances).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(FakeWebSocket.instances).toHaveLength(3);

    // 3rd close -> 4s (capped at reconnectMaxMs)
    FakeWebSocket.instances[2].emit('close');
    vi.advanceTimersByTime(3999);
    expect(FakeWebSocket.instances).toHaveLength(3);
    vi.advanceTimersByTime(1);
    expect(FakeWebSocket.instances).toHaveLength(4);

    // Successful auth_ok resets backoff back to 1s
    FakeWebSocket.instances[3].emit('message', { data: JSON.stringify({ type: 'auth_ok' }) });
    FakeWebSocket.instances[3].emit('close');
    vi.advanceTimersByTime(1000);
    expect(FakeWebSocket.instances).toHaveLength(5);

    client.disconnect();
  });

  it('does not reconnect after auth_invalid or manual disconnect', () => {
    vi.useFakeTimers();
    vi.stubGlobal('WebSocket', FakeWebSocket);
    const onStates = vi.fn();
    const onError = vi.fn();

    // Case 1: auth_invalid
    const client1 = new HomeAssistantClient('http://ha.local:8123', 'bad', onStates, onError, {
      reconnectBaseMs: 1000,
    });
    client1.connect();
    FakeWebSocket.instances[0].emit('message', { data: JSON.stringify({ type: 'auth_invalid' }) });
    expect(onError).toHaveBeenCalledWith(expect.objectContaining({ kind: 'auth' }));
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(1);

    // Case 2: disconnect cancels pending reconnect timer
    const client2 = new HomeAssistantClient('http://ha.local:8123', 'good', onStates, onError, {
      reconnectBaseMs: 1000,
    });
    client2.connect();
    expect(FakeWebSocket.instances).toHaveLength(2);
    FakeWebSocket.instances[1].emit('close');
    client2.disconnect();
    vi.advanceTimersByTime(60_000);
    expect(FakeWebSocket.instances).toHaveLength(2);
  });
});
