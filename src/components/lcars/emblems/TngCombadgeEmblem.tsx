import React from 'react';
import { SvgEmblem, type EmblemProps } from './SvgEmblem';

export const TngCombadgeEmblem: React.FC<EmblemProps> = (props) => (
  <SvgEmblem variant="tng" label='TNG Combadge' {...props} />
);
