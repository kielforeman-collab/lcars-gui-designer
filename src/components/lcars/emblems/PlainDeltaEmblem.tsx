import React from 'react';
import { SvgEmblem, type EmblemProps } from './SvgEmblem';

export const PlainDeltaEmblem: React.FC<EmblemProps> = (props) => (
  <SvgEmblem variant="plain" label='Plain Delta' {...props} />
);
