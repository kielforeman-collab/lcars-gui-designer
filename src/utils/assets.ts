/**
 * Subpath-aware asset URLs (Phase 8, §6.3).
 *
 * The Studio is a static app that can be served from the site root (Vercel)
 * or from a subpath — OpenSolarPi's daemon serves the built bundle under
 * `/designer`. Anything in `public/` must be addressed relative to the
 * app's base, or it 404s under a subpath. Vite rewrites *bundled* imports
 * automatically, but plain string URLs in code do not get that treatment,
 * so they go through here.
 *
 * `import.meta.env.BASE_URL` is Vite's configured base: `'/'` on Vercel,
 * `'./'` when the base is relative, or `'/designer/'` when served from the
 * daemon. Vite normalizes it to always end in `/`, so joining is just
 * concatenation after stripping the caller's leading slash.
 *
 * The access is written defensively (no `vite/client` types): the MCP
 * server type-checks this file transitively through its own tsconfig,
 * which has no Vite types, so a bare `import.meta.env` would fail its
 * build. At runtime under Vite the value is always present.
 */
export function assetUrl(path: string): string {
  const base =
    (import.meta as unknown as { env?: { BASE_URL?: string } }).env?.BASE_URL ?? '/';
  const clean = path.replace(/^\//, '');
  return `${base}${clean}`;
}

/**
 * The default emblem image: a delta-shield drawn in code as an inline SVG
 * data URI. This replaces the Starfleet Command PNG copied from
 * TheLCARS.com (public/assets/aistudio/sfcmd_6af63a7a.png), removed Dec
 * 2026 for licensing cleanliness — no third-party image ships with the
 * Studio. Users can still point the emblem widget at any image URL.
 */
const EMBLEM_SVG =
  "<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 120'>" +
  "<path d='M50 4 L92 108 Q50 92 8 108 Z' fill='#FF9900'/>" +
  "<path d='M50 34 L68 84 Q50 75 32 84 Z' fill='#000000'/>" +
  "<circle cx='50' cy='58' r='7' fill='#FFCC99'/>" +
  '</svg>';

export const STARFLEET_EMBLEM_ASSET =
  'data:image/svg+xml;utf8,' + encodeURIComponent(EMBLEM_SVG);

export function starfleetEmblemUrl(): string {
  return STARFLEET_EMBLEM_ASSET;
}
