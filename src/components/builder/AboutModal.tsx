import React from 'react';
import { Info, X } from 'lucide-react';

interface AboutModalProps {
  onClose: () => void;
}

const CREDITS: { name: string; href?: string; detail: string }[] = [
  {
    name: 'TheLCARS.com — Jim Robertus',
    href: 'https://www.thelcars.com/',
    detail:
      'Version 26 theme specifications. The Studio\u2019s seven theme palettes use the exact colour values from the v26 CSS, and its component geometry follows the v26 specs.',
  },
  {
    name: 'LCARdS',
    href: 'https://lcards.unimatrix01.ca/',
    detail:
      'The Home Assistant LCARS theme; its documentation informed the elbow geometry and the YAML export format.',
  },
  {
    name: 'lcarsde',
    href: 'https://lcarsde.github.io/',
    detail:
      'Desktop-environment LCARS geometry reference (geometry only — lcarsde is GPL, so its code is never copied).',
  },
  {
    name: 'Star Trek: The Next Generation Technical Manual',
    detail: 'Sternbach & Okuda, 1991 — background reference for LCARS layout conventions.',
  },
];

export const AboutModal: React.FC<AboutModalProps> = ({ onClose }) => {
  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-lg bg-[#111318] border border-[#262B38] rounded-xl shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-[#222632] flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-neutral-100 inline-flex items-center gap-2">
              <Info className="w-4 h-4 text-[#FF9900]" />
              About LCARdS Studio
            </h2>
            <p className="text-xs text-neutral-400 mt-0.5">
              A drag-and-drop LCARS layout builder.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close about modal"
            className="p-1.5 text-neutral-400 hover:text-white rounded-md hover:bg-[#1E222E]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 max-h-[70vh] overflow-y-auto">
          {/* LCARS bar strip */}
          <div className="flex items-center gap-1.5 mb-4 h-3">
            <div className="w-8 h-full rounded-l-full bg-[#FF9900]" />
            <div className="flex-1 h-full bg-[#CC99CC]" />
            <div className="w-5 h-full rounded-r-full bg-[#9999FF]" />
          </div>

          <h3 className="text-xs font-semibold tracking-wider text-neutral-300 uppercase">
            Credits
          </h3>
          <p className="text-xs text-neutral-400 mt-1.5">
            LCARdS Studio stands on the work of the LCARS community:
          </p>
          <ul className="mt-3 space-y-3">
            {CREDITS.map((credit) => (
              <li key={credit.name} className="text-xs leading-relaxed">
                {credit.href ? (
                  <a
                    href={credit.href}
                    target="_blank"
                    rel="noreferrer"
                    className="font-semibold text-[#FF9900] hover:text-[#FFCC99]"
                  >
                    {credit.name}
                  </a>
                ) : (
                  <span className="font-semibold text-neutral-200">{credit.name}</span>
                )}
                <span className="text-neutral-400"> — {credit.detail}</span>
              </li>
            ))}
          </ul>

          <h3 className="text-xs font-semibold tracking-wider text-neutral-300 uppercase mt-5">
            Licence
          </h3>
          <p className="text-xs text-neutral-400 mt-1.5 leading-relaxed">
            Apache License 2.0. Copyright 2026 Kiel Foreman. Theme colour
            values and component geometry derive from the sources above; the
            code is original; key tones are synthesized. Emblem artwork:
            plain/Kelvin delta paths from Emblemudenstjerne.svg and
            Emblem.svg by Jesperhansen1972 (CC BY-SA 3.0), TNG combadge
            from Starfleet Combadge TNG.svg by Shisma (CC BY 3.0), TOS
            patch paths from USS Enterprise Patch = Science.svg by Shisma /
            Eugenio Hansen (CC BY-SA 4.0), via Wikimedia Commons
            Category:Starfleet_Delta; Alt-Future and Future Imperfect
            geometry measured from FanSets pin references. Commons licences
            cover the fan-art files only.
          </p>
          <p className="text-[11px] text-neutral-500 mt-4 leading-relaxed">
            LCARS and Star Trek are trademarks of CBS Studios Inc. This is an
            unofficial fan-made tool, not affiliated with or endorsed by CBS
            or Paramount.
          </p>
        </div>
      </div>
    </div>
  );
};
