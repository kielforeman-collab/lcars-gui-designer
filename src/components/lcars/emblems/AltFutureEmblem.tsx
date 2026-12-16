import React from 'react';
import { SvgEmblem, type EmblemProps } from './SvgEmblem';

export const AltFutureEmblem: React.FC<EmblemProps> = (props) => (
  <SvgEmblem variant="alt-future" label='Alt-Future Combadge' {...props} />
);
