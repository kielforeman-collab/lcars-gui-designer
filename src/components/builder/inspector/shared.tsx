import React from "react";
import { COLOR_TOKENS, resolveColor } from "../../../data/themes";
import type {
  CapStyle,
  ElbowCorner,
  LcarsColorToken,
  LcarsThemePalette,
  SchematicPreset,
  SoundPreset,
} from "../../../types/lcars";
import { starfleetEmblemUrl } from "../../../utils/assets";

export const CAP_STYLES: { value: CapStyle; label: string }[] = [
  { value: 'pill', label: 'Pill' },
  { value: 'left', label: 'Left Cap' },
  { value: 'right', label: 'Right Cap' },
  { value: 'square', label: 'Square' },
];

export const ELBOW_VARIANT_GROUPS: { label: string; items: { value: ElbowCorner; label: string }[] }[] = [
  {
    label: 'Corner',
    items: [
      { value: 'top-left', label: 'Top Left' },
      { value: 'top-right', label: 'Top Right' },
      { value: 'bottom-left', label: 'Bottom Left' },
      { value: 'bottom-right', label: 'Bottom Right' },
    ],
  },
  {
    label: 'Contained — bar with elbows at both ends',
    items: [
      { value: 'header-contained', label: 'Header' },
      { value: 'footer-contained', label: 'Footer' },
    ],
  },
  {
    label: 'Open — plain bar, no arms',
    items: [
      { value: 'header-open', label: 'Header' },
      { value: 'footer-open', label: 'Footer' },
    ],
  },
  {
    label: 'Diagonal cap — straight cut, not curved',
    items: [
      { value: 'diagonal-cap-left', label: 'Top Left' },
      { value: 'diagonal-cap-right', label: 'Top Right' },
      { value: 'diagonal-cap-footer-left', label: 'Bottom Left' },
      { value: 'diagonal-cap-footer-right', label: 'Bottom Right' },
    ],
  },
];

export const SCHEMATIC_PRESETS: { value: SchematicPreset; label: string }[] = [
  { value: 'msd', label: 'Starship MSD' },
  { value: 'warp-core', label: 'Warp Core' },
  { value: 'sensors', label: 'Sensor Grid' },
  { value: 'deck-plan', label: 'Habitat Plan' },
];

export const SOUND_PRESETS: { value: SoundPreset; label: string }[] = [
  { value: 'beep1', label: 'Beep 1 (TNG Soft)' },
  { value: 'beep2', label: 'Beep 2 (Command)' },
  { value: 'beep3', label: 'Beep 3 (Confirm)' },
  { value: 'beep4', label: 'Beep 4 (Alert)' },
  { value: 'picard-key', label: 'Picard Keypad' },
];

export const STARFLEET_EMBLEM_URL = starfleetEmblemUrl();

export const ColorPickerRow: React.FC<{
  label: string;
  value: LcarsColorToken;
  theme: LcarsThemePalette;
  onChange: (token: LcarsColorToken) => void;
}> = ({ label, value, theme, onChange }) => (
  <div>
    <div className="flex items-center justify-between mb-1.5">
      <span className="text-[11px] font-medium text-neutral-400">{label}</span>
      <span className="text-[11px] text-neutral-500">{theme.colorLabels[value]}</span>
    </div>
    <div className="grid grid-cols-8 gap-1.5">
      {COLOR_TOKENS.map((token) => {
        const hex = resolveColor(theme, token);
        const active = value === token;
        return (
          <button
            key={token}
            type="button"
            title={theme.colorLabels[token]}
            onClick={() => onChange(token)}
            className={`h-6 rounded-[4px] transition-transform ${
              active ? 'ring-2 ring-white scale-105' : 'hover:scale-105 opacity-85 hover:opacity-100'
            }`}
            style={{ backgroundColor: hex }}
          />
        );
      })}
    </div>
  </div>
);

