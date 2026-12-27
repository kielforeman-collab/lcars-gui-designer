import React, { useId, useMemo } from 'react';
import { EMBLEM_ART, scopeSvgIds, type EmblemVariant } from '../../../utils/emblemArt';

export interface EmblemProps { className?: string; style?: React.CSSProperties; }

/** Scalable inline-SVG emblem; geometry lives in utils/emblemArt.
 *  Internal SVG IDs (gradients/filters/clipPaths) are scoped per mount
 *  via `useId()` so multiple instances never collide in the DOM. */
export const SvgEmblem: React.FC<EmblemProps & { variant: EmblemVariant; label: string }> =
  ({ variant, label, className, style }) => {
    const uid = useId();
    const art = EMBLEM_ART[variant];
    const inner = useMemo(() => scopeSvgIds(art.inner, uid), [art.inner, uid]);
    return (
      <svg viewBox={art.viewBox} role="img" aria-label={label} className={className} style={style}
        dangerouslySetInnerHTML={{ __html: inner }} />
    );
  };
