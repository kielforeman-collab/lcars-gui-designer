// Build identity shown in the title bar so it is always clear which build
// of LCARdS Studio is running (main vs a Vercel PR preview vs local dev).
//
// The values are injected at build time by vite.config.ts (`define`):
//   __APP_VERSION__      — the `version` field of package.json.
//   __APP_COMMIT_FULL__  — the full git commit SHA. On Vercel this comes from
//                          VERCEL_GIT_COMMIT_SHA; locally it is the checkout's
//                          HEAD, and '' when there is no git checkout.
//   __APP_COMMIT_SHORT__ — first 7 chars of the SHA, or 'dev' when unknown.
//
// The `typeof` guards never throw for an unbound identifier, so this module
// still loads if it is ever run outside a Vite build (where `define` never
// ran) instead of crashing on a missing global.

declare const __APP_VERSION__: string;
declare const __APP_COMMIT_FULL__: string;
declare const __APP_COMMIT_SHORT__: string;

/** App version from package.json, e.g. "0.1.0". */
export const APP_VERSION: string =
  typeof __APP_VERSION__ !== 'undefined' && __APP_VERSION__ ? __APP_VERSION__ : '0.0.0';

/** Full commit SHA of this build, or '' when unknown (no git checkout). */
export const APP_COMMIT_FULL: string =
  typeof __APP_COMMIT_FULL__ !== 'undefined' ? __APP_COMMIT_FULL__ : '';

/** Short commit SHA (7 chars) for display, or 'dev' when unknown. */
export const APP_COMMIT_SHORT: string =
  typeof __APP_COMMIT_SHORT__ !== 'undefined' && __APP_COMMIT_SHORT__
    ? __APP_COMMIT_SHORT__
    : 'dev';

/** Title-bar text, e.g. "v0.1.0 · abc1234" or "v0.1.0 · dev". */
export const APP_BUILD_LABEL: string = `v${APP_VERSION} · ${APP_COMMIT_SHORT}`;

/** Tooltip for the title-bar label — carries the full SHA when known. */
export const APP_BUILD_TITLE: string = APP_COMMIT_FULL
  ? `LCARdS Studio v${APP_VERSION} — commit ${APP_COMMIT_FULL}`
  : `LCARdS Studio v${APP_VERSION} — local development build`;
