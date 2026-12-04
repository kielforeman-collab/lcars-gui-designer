import { LcarsColorToken, LcarsThemeId, LcarsThemePalette } from '../types/lcars';

// Exact color values extracted from the uploaded TheLCARS.com Version 26 theme CSS files
export const LCARS_THEMES: Record<LcarsThemeId, LcarsThemePalette> = {
  classic: {
    id: 'classic',
    name: 'Classic (v26)',
    era: 'TNG · 2364–2371',
    background: '#000000',
    textOnDark: '#baa4e5',
    textOnBlock: '#000000',
    defaultSound: 'beep2',
    colors: {
      primary: '#eb943a', // --orange
      secondary: '#baa4e5', // --african-violet
      accent: '#ea9c72', // --butterscotch
      info: '#8899ff', // --bluey
      highlight: '#edb378', // --barley
      muted: '#c47d69', // --subdued-sienna
      ice: '#fcc19f', // --almond-creme
      alert: '#cf4f4f', // --red
    },
    colorLabels: {
      primary: 'Orange',
      secondary: 'African Violet',
      accent: 'Butterscotch',
      info: 'Bluey',
      highlight: 'Barley',
      muted: 'Subdued Sienna',
      ice: 'Almond Creme',
      alert: 'LCARS Red',
    },
  },
  picard: {
    id: 'picard',
    name: 'Picard (v26)',
    era: 'Starfleet · 2399–2402',
    background: '#000000',
    textOnDark: '#9ea5ba',
    textOnBlock: '#000000',
    defaultSound: 'picard-key',
    colors: {
      primary: '#6d748c', // --primary-gray
      secondary: '#9ea5ba', // --light-gray
      accent: '#ff977b', // --pale-orange-red
      info: '#37a6d1', // --blue
      highlight: '#d2d5df', // --ghost-gray
      muted: '#52596e', // --medium-dark-gray
      ice: '#41c4f7', // --bright-blue
      alert: '#e7442a', // --orange-red
    },
    colorLabels: {
      primary: 'Primary Gray',
      secondary: 'Light Gray',
      accent: 'Pale Orange-Red',
      info: 'Starfleet Blue',
      highlight: 'Ghost Gray',
      muted: 'Medium Dark Gray',
      ice: 'Bright Blue',
      alert: 'Orange-Red',
    },
  },
  voyager: {
    id: 'voyager',
    name: 'Voyager (v26)',
    era: 'Intrepid · 2371–2378',
    background: '#000000',
    textOnDark: '#70b5ff',
    textOnBlock: '#000000',
    defaultSound: 'beep2',
    colors: {
      primary: '#ffbb33', // --command-gold
      secondary: '#828cad', // --silver
      accent: '#ffe1ca', // --pumpkin-seed
      info: '#2288ff', // --science-blue
      highlight: '#fb9004', // --autumn-leaves
      muted: '#74788b', // --pewter
      ice: '#99ccff', // --frost
      alert: '#ff3300', // --red-alert
    },
    colorLabels: {
      primary: 'Command Gold',
      secondary: 'Silver',
      accent: 'Pumpkin Seed',
      info: 'Science Blue',
      highlight: 'Autumn Leaves',
      muted: 'Pewter',
      ice: 'Frost',
      alert: 'Red Alert',
    },
  },
  'lower-decks': {
    id: 'lower-decks',
    name: 'Lower Decks (v26)',
    era: 'California Class · 2380',
    background: '#000000',
    textOnDark: '#ff9911',
    textOnBlock: '#000000',
    defaultSound: 'beep2',
    colors: {
      primary: '#ff7700', // --orange
      secondary: '#ff4400', // --october-sunset
      accent: '#ffaa44', // --harvestgold
      info: '#ffcc99', // --honey
      highlight: '#ff9911', // --daybreak
      muted: '#cc5500', // --pumpkin-pie
      ice: '#ffeecc', // --butter
      alert: '#ff3300', // alert crimson
    },
    colorLabels: {
      primary: 'Orange',
      secondary: 'October Sunset',
      accent: 'Harvest Gold',
      info: 'Honey',
      highlight: 'Daybreak',
      muted: 'Pumpkin Pie',
      ice: 'Butter',
      alert: 'Red Alert',
    },
  },
  'lower-decks-padd': {
    id: 'lower-decks-padd',
    name: 'Lower Decks PADD (v26)',
    era: 'PADD Terminal · 2380',
    background: '#000000',
    textOnDark: '#7799dd',
    textOnBlock: '#000000',
    defaultSound: 'beep1',
    colors: {
      primary: '#5588ee', // --alpha-blue
      secondary: '#7799dd', // --beta-blue
      accent: '#66ccff', // --arctic-ice
      info: '#88eeff', // --radioactive
      highlight: '#99ccff', // --arctic-snow
      muted: '#455580', // --night-rain
      ice: '#f3f3fc', // --starship-white
      alert: '#ff3300', // --sunset-red
    },
    colorLabels: {
      primary: 'Alpha Blue',
      secondary: 'Beta Blue',
      accent: 'Arctic Ice',
      info: 'Radioactive',
      highlight: 'Arctic Snow',
      muted: 'Night Rain',
      ice: 'Starship White',
      alert: 'Sunset Red',
    },
  },
  'nemesis-blue': {
    id: 'nemesis-blue',
    name: 'Nemesis Blue (v26)',
    era: 'Sovereign · 2379',
    background: '#000000',
    textOnDark: '#6699ff',
    textOnBlock: '#000000',
    defaultSound: 'beep3',
    colors: {
      primary: '#2266ff', // --evening
      secondary: '#6699ff', // --cool
      accent: '#d29270', // --sand
      info: '#88bbff', // --ghost
      highlight: '#ff8833', // --tangerine
      muted: '#52526a', // --galaxy-gray
      ice: '#ebf0ff', // --moonbeam
      alert: '#da2537', // --cardinal
    },
    colorLabels: {
      primary: 'Evening Blue',
      secondary: 'Cool Blue',
      accent: 'Sand',
      info: 'Ghost Blue',
      highlight: 'Tangerine',
      muted: 'Galaxy Gray',
      ice: 'Moonbeam',
      alert: 'Cardinal',
    },
  },
  'red-alert': {
    id: 'red-alert',
    name: 'Red Alert',
    era: 'Tactical Condition',
    background: '#080000',
    textOnDark: '#ff4433',
    textOnBlock: '#000000',
    defaultSound: 'beep4',
    colors: {
      primary: '#ee2222',
      secondary: '#aa1111',
      accent: '#ff6655',
      info: '#cc3322',
      highlight: '#ff9988',
      muted: '#881111',
      ice: '#ffbbbb',
      alert: '#ff0000',
    },
    colorLabels: {
      primary: 'Alert Red',
      secondary: 'Deep Crimson',
      accent: 'Signal Coral',
      info: 'Tactical Red',
      highlight: 'Flare Pink',
      muted: 'Dark Ruby',
      ice: 'Warning Pale',
      alert: 'Critical Red',
    },
  },
};

export const LCARS_THEME_LIST: LcarsThemePalette[] = Object.values(LCARS_THEMES);

export const COLOR_TOKENS: LcarsColorToken[] = [
  'primary',
  'secondary',
  'accent',
  'info',
  'highlight',
  'muted',
  'ice',
  'alert',
];

export function resolveColor(theme: LcarsThemePalette, token: LcarsColorToken): string {
  return theme.colors[token] ?? theme.colors.primary;
}
