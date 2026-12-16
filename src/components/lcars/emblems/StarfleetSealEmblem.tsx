import React from 'react';
import { STARFLEET_SEAL_DATA_URI } from '../../../utils/starfleetSeal';
import type { EmblemProps } from './SvgEmblem';

/** Restored blue Starfleet Command seal (raster, unchanged). */
export const StarfleetSealEmblem: React.FC<EmblemProps> = ({ className, style }) => (
  <img src={STARFLEET_SEAL_DATA_URI} alt="Starfleet Command Seal"
    className={className} style={style} />
);
