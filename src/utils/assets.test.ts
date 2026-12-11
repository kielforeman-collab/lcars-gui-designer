import { describe, expect, it } from 'vitest';
import { assetUrl, starfleetEmblemUrl } from './assets';

describe('assetUrl', () => {
  it('keeps root-absolute URLs unchanged under the default base', () => {
    // Vitest runs with Vite's default base '/', so the helper must be a
    // no-op there — the Studio on Vercel behaves exactly as before.
    expect(assetUrl('/assets/example.png')).toBe(
      '/assets/example.png',
    );
  });

  it('accepts a path without a leading slash too', () => {
    expect(assetUrl('assets/example.png')).toBe(
      '/assets/example.png',
    );
  });

  it('serves the emblem as a self-drawn inline SVG, no bundled image', () => {
    expect(starfleetEmblemUrl()).toMatch(/^data:image\/svg\+xml;utf8,/);
  });
});
