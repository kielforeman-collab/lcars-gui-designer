/**
 * Subpath-aware asset URLs (Phase 8, §6.3).
 *
 * The Studio is a static app that can be served from the site root (Vercel)
 * or from a subpath — OpenSolarPi's daemon serves the built bundle under
 * `/designer`. Anything in `public/` (the `/assets/aistudio/` sounds and
 * images) must be addressed relative to the app's base, or it 404s under
 * a subpath. Vite rewrites *bundled* imports automatically, but plain
 * string URLs in code do not get that treatment, so they go through here.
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

/** The bundled Starfleet emblem image (public/assets/aistudio). */
export const STARFLEET_EMBLEM_ASSET = '/assets/aistudio/sfcmd_6af63a7a.png';

export function starfleetEmblemUrl(): string {
  return assetUrl(STARFLEET_EMBLEM_ASSET);
}
