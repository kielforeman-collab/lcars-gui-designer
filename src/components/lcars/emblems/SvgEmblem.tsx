import React from 'react';
import { EMBLEM_ART, type EmblemVariant } from '../../../utils/emblemArt';

export interface EmblemProps { className?: string; style?: React.CSSProperties; }

/** Scalable inline-SVG emblem; geometry lives in utils/emblemArt. */
export const SvgEmblem: React.FC<EmblemProps & { variant: Exclude<EmblemVariant, 'seal'>; label: string }> =
  ({ variant, label, className, style }) => {
    const art = EMBLEM_ART[variant];
    return (
      <svg viewBox={art.viewBox} role="img" aria-label={label} className={className} style={style}
        dangerouslySetInnerHTML={{ __html: art.inner }} />
    );
  };
