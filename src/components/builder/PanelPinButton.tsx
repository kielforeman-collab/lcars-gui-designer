import React from 'react';
import { Pin, PinOff } from 'lucide-react';

/**
 * Pin toggle shared by the two side panels. Pinned = the panel stays
 * docked open; unpinned = it auto-hides into the screen edge and
 * slides out on hover.
 */
export const PanelPinButton: React.FC<{
  pinned: boolean;
  label: string;
  onToggle: () => void;
}> = ({ pinned, label, onToggle }) => (
  <button
    type="button"
    title={
      pinned
        ? `Unpin ${label} — auto-hide into the screen edge`
        : `Pin ${label} open`
    }
    aria-pressed={pinned}
    aria-label={pinned ? `Unpin ${label}` : `Pin ${label} open`}
    onClick={onToggle}
    className={`p-1.5 rounded-md transition-colors ${
      pinned
        ? 'text-[#FF9900] bg-[#1D2230]'
        : 'text-neutral-400 hover:text-white hover:bg-[#1E222E]'
    }`}
  >
    {pinned ? <Pin className="w-3.5 h-3.5" /> : <PinOff className="w-3.5 h-3.5" />}
  </button>
);
