import { vi } from 'vitest';

/**
 * Minimal browser-API stubs for jsdom component tests (`ResizeObserver`,
 * `matchMedia`, `Audio`). Safe to call once per test file in `beforeAll`.
 */
export function installDomStubs(): void {
  if (typeof globalThis.ResizeObserver === 'undefined') {
    class MockResizeObserver {
      observe(): void {}
      unobserve(): void {}
      disconnect(): void {}
    }
    vi.stubGlobal('ResizeObserver', MockResizeObserver);
  }

  if (typeof window !== 'undefined' && typeof window.matchMedia !== 'function') {
    Object.defineProperty(window, 'matchMedia', {
      writable: true,
      value: (query: string) => ({
        matches: false,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
      }),
    });
  }

  if (typeof globalThis.Audio === 'undefined' || typeof window !== 'undefined') {
    class MockAudio {
      currentTime = 0;
      volume = 1;
      preload = '';
      play(): Promise<void> {
        return Promise.resolve();
      }
    }
    vi.stubGlobal('Audio', MockAudio);
  }
}
