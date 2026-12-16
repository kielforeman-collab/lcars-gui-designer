import React from 'react';
import { SvgEmblem, type EmblemProps } from './SvgEmblem';

export const TosEmblem: React.FC<EmblemProps> = (props) => (
  <SvgEmblem variant="tos" label='TOS Original Series Emblem' {...props} />
);
