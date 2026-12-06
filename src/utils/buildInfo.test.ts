import fs from 'node:fs';
import {describe, expect, it} from 'vitest';
import {
  APP_BUILD_LABEL,
  APP_BUILD_TITLE,
  APP_COMMIT_FULL,
  APP_COMMIT_SHORT,
  APP_VERSION,
} from './buildInfo';

// The version shown in the title bar must be the one in package.json —
// read the file directly so the test fails if the two ever drift apart.
function packageJsonVersion(): string {
  const pkg = JSON.parse(
    fs.readFileSync(new URL('../../package.json', import.meta.url), 'utf8'),
  ) as {version: string};
  return pkg.version;
}

describe('buildInfo', () => {
  it('derives the app version from package.json', () => {
    expect(APP_VERSION).toBe(packageJsonVersion());
    expect(APP_VERSION).toMatch(/^\d+\.\d+\.\d+$/);
    expect(APP_VERSION).not.toBe('0.0.0');
  });

  it('shows a short commit SHA or the dev label, never a fake SHA', () => {
    expect(APP_COMMIT_SHORT === 'dev' || /^[0-9a-f]{7}$/.test(APP_COMMIT_SHORT)).toBe(true);
    expect(APP_COMMIT_FULL === '' || /^[0-9a-f]{40}$/.test(APP_COMMIT_FULL)).toBe(true);
    if (APP_COMMIT_SHORT !== 'dev') {
      expect(APP_COMMIT_FULL.startsWith(APP_COMMIT_SHORT)).toBe(true);
    }
  });

  it('renders the title-bar label as "v<version> · <short sha|dev>"', () => {
    expect(APP_BUILD_LABEL).toBe(`v${APP_VERSION} · ${APP_COMMIT_SHORT}`);
  });

  it('carries the full SHA in the tooltip when known', () => {
    if (APP_COMMIT_FULL) {
      expect(APP_BUILD_TITLE).toContain(APP_COMMIT_FULL);
    } else {
      expect(APP_BUILD_TITLE).toContain('local development build');
    }
  });
});
