import React from 'react';
import { SvgEmblem, type EmblemProps } from './SvgEmblem';

export const KelvinEmblem: React.FC<EmblemProps> = (props) => (
  <SvgEmblem variant="kelvin" label='Kelvin Timeline Emblem' {...props} />
);
