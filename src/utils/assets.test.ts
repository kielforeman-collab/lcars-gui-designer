import { describe, expect, it } from 'vitest';
import { assetUrl, starfleetEmblemUrl } from './assets';

describe('assetUrl', () => {
  it('keeps root-absolute URLs unchanged under the default base', () => {
    // Vitest runs with Vite's default base '/', so the helper must be a
    // no-op there — the Studio on Vercel behaves exactly as before.
    expect(assetUrl('/assets/aistudio/beep1_ea4ec333.mp3')).toBe(
      '/assets/aistudio/beep1_ea4ec333.mp3',
    );
  });

  it('accepts a path without a leading slash too', () => {
    expect(assetUrl('assets/aistudio/beep1_ea4ec333.mp3')).toBe(
      '/assets/aistudio/beep1_ea4ec333.mp3',
    );
  });

  it('resolves the bundled emblem through the same helper', () => {
    expect(starfleetEmblemUrl()).toBe(
      '/assets/aistudio/sfcmd_6af63a7a.png',
    );
  });
});
