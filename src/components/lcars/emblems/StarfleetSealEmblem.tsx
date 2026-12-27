import React from 'react';
import { SvgEmblem, type EmblemProps } from './SvgEmblem';

/** Vector-traced Starfleet Command seal SVG. */
export const StarfleetSealEmblem: React.FC<EmblemProps> = (p) => (
  <SvgEmblem variant="seal" label="Starfleet Command Seal" {...p} />
);
