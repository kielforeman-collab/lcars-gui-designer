import React from 'react';
import type { EmblemVariant } from '../../../utils/emblemArt';
import { StarfleetSealEmblem } from './StarfleetSealEmblem';
import { PlainDeltaEmblem } from './PlainDeltaEmblem';
import { TngCombadgeEmblem } from './TngCombadgeEmblem';
import { AltFutureEmblem } from './AltFutureEmblem';
import { FutureImperfectEmblem } from './FutureImperfectEmblem';
import { KelvinEmblem } from './KelvinEmblem';
import { TosEmblem } from './TosEmblem';
import type { EmblemProps } from './SvgEmblem';

export const EMBLEM_COMPONENTS: Record<EmblemVariant, React.FC<EmblemProps>> = {
  seal: StarfleetSealEmblem,
  plain: PlainDeltaEmblem,
  tng: TngCombadgeEmblem,
  'alt-future': AltFutureEmblem,
  'future-imperfect': FutureImperfectEmblem,
  kelvin: KelvinEmblem,
  tos: TosEmblem,
};

export const EmblemView: React.FC<EmblemProps & { variant: EmblemVariant }> = ({ variant, ...props }) => {
  const C = EMBLEM_COMPONENTS[variant];
  return <C {...props} />;
};
