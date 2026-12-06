import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  DATA_SOURCE_SETTINGS_KEY,
  DEFAULT_DATA_SOURCE_SETTINGS,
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
