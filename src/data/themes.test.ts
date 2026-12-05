import { describe, expect, it } from 'vitest';
import {
  CUSTOM_THEME_TOKENS,
  LCARS_THEMES,
  createCustomTheme,
  downloadCustomThemeJson,
  isValidHexColor,
  parseCustomThemeJson,
  resolveTheme,
} from '../data/themes';

describe('resolveTheme', () => {
  it('returns the built-in palette for a built-in theme id', () => {
    expect(resolveTheme({ themeId: 'picard' })).toBe(LCARS_THEMES.picard);
  });

  it('returns the custom palette when themeId is custom and one is present', () => {
    const custom = createCustomTheme(LCARS_THEMES.classic, 'Mine');
    const resolved = resolveTheme({ themeId: 'custom', customTheme: custom });
    expect(resolved.colors.primary).toBe(LCARS_THEMES.classic.colors.primary);
    expect(resolved.name).toBe('Mine');
  });

  it('falls back to the built-in when themeId is custom but no custom theme is stored', () => {
    expect(resolveTheme({ themeId: 'custom' })).toBe(LCARS_THEMES.classic);
  });

  it('falls back to classic for an unknown theme id', () => {
    expect(
      resolveTheme({ themeId: 'not-a-theme' as never }),
    ).toBe(LCARS_THEMES.classic);
  });
});

describe('createCustomTheme', () => {
  it('duplicates the base palette with a new id and name', () => {
    const custom = createCustomTheme(LCARS_THEMES.picard, 'My Picard');
    expect(custom.name).toBe('My Picard');
    expect(custom.id).not.toBe('picard');
    expect(custom.colors).toEqual(LCARS_THEMES.picard.colors);
    // Editing the copy must not mutate the built-in.
    custom.colors.primary = '#000000';
    expect(LCARS_THEMES.picard.colors.primary).not.toBe('#000000');
  });

  it('covers all 8 tokens', () => {
    const custom = createCustomTheme(LCARS_THEMES.classic, 'X');
    expect(Object.keys(custom.colors).sort()).toEqual([...CUSTOM_THEME_TOKENS].sort());
  });
});

describe('isValidHexColor', () => {
  it('accepts #rrggbb and #rgb, rejects the rest', () => {
    expect(isValidHexColor('#FF9900')).toBe(true);
    expect(isValidHexColor('#f90')).toBe(true);
    expect(isValidHexColor('FF9900')).toBe(false);
    expect(isValidHexColor('#FF99')).toBe(false);
    expect(isValidHexColor('red')).toBe(false);
    expect(isValidHexColor('')).toBe(false);
  });
});

describe('parseCustomThemeJson', () => {
  const valid = JSON.stringify({
    id: 'custom-abc',
    name: 'Mine',
    era: 'Custom theme',
    background: '#000000',
    textOnDark: '#ffffff',
    textOnBlock: '#000000',
    defaultSound: 'beep1',
    colors: {
      primary: '#FF9900',
      secondary: '#99CCFF',
      accent: '#CC99CC',
      info: '#FFCC66',
      highlight: '#FFFF99',
      muted: '#8899CC',
      ice: '#99CCFF',
      alert: '#FF0000',
    },
    colorLabels: {
      primary: 'Orange',
      secondary: 'Light Blue',
      accent: 'Lilac',
      info: 'Yellow',
      highlight: 'Pale Yellow',
      muted: 'Slate Blue',
      ice: 'Ice Blue',
      alert: 'Red',
    },
  });

  it('parses a valid theme file', () => {
    const theme = parseCustomThemeJson(valid);
    expect(theme.name).toBe('Mine');
    expect(theme.colors.primary).toBe('#FF9900');
  });

  it('rejects non-JSON, missing names, and bad token colours', () => {
    expect(() => parseCustomThemeJson('{nope')).toThrow('JSON');
    expect(() => parseCustomThemeJson(JSON.stringify({ colors: {} }))).toThrow('name');
    const bad = JSON.parse(valid) as Record<string, unknown>;
    (bad.colors as Record<string, unknown>).primary = 'orange';
    expect(() => parseCustomThemeJson(JSON.stringify(bad))).toThrow('primary');
  });

  it('round-trips through download (blob URL creation)', () => {
    // Browser-only helper (uses window.document): skip in the node env.
    if (typeof window === 'undefined' || typeof URL.createObjectURL !== 'function') {
      return;
    }
    const theme = parseCustomThemeJson(valid);
    expect(() => downloadCustomThemeJson(theme)).not.toThrow();
  });
});
