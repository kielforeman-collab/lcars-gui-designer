import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import {execSync} from 'node:child_process';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

// App version shown in the title bar (src/utils/buildInfo.ts renders it).
// The commit SHA answers "which build is this?" — Vercel sets
// VERCEL_GIT_COMMIT_SHA on preview/production deploys; locally we fall back
// to the current checkout's HEAD, and to '' when there is no git checkout
// (the app then shows a "dev" label instead of a fake SHA).
function resolveCommitSha(): string {
  const fromVercel = process.env.VERCEL_GIT_COMMIT_SHA?.trim();
  if (fromVercel) return fromVercel;
  try {
    return execSync('git rev-parse HEAD', {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return '';
  }
}

const appVersion: string = (
  JSON.parse(fs.readFileSync(path.resolve(import.meta.dirname, 'package.json'), 'utf8')) as {
    version: string;
  }
).version;
const commitSha = resolveCommitSha();

export default defineConfig(() => {
  return {
    // Subpath hosting (Phase 8, §6.3): OpenSolarPi's daemon serves the
    // built bundle under /designer, so asset URLs must be relative by
    // default. VITE_BASE overrides it (e.g. '/designer/' for an
    // absolute subpath, '/' for the old root behaviour). Relative base
    // also works served from the site root on Vercel.
    base: process.env.VITE_BASE ?? './',
    define: {
      __APP_VERSION__: JSON.stringify(appVersion),
      __APP_COMMIT_FULL__: JSON.stringify(commitSha),
      __APP_COMMIT_SHORT__: JSON.stringify(commitSha ? commitSha.slice(0, 7) : 'dev'),
    },
    plugins: [
      react(),
      tailwindcss(),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules\/(react|react-dom|scheduler)\//,
                priority: 20,
              },
              {
                name: 'vendor-zod',
                test: /node_modules\/zod\//,
                priority: 15,
              },
              {
                name: 'vendor-icons',
                test: /node_modules\/lucide-react\//,
                priority: 10,
              },
            ],
          },
        },
      },
    },
    server: {
      // HMR is disabled in AI Studio via DISABLE_HMR env var.
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr: process.env.DISABLE_HMR !== 'true',
      // Disable file watching when DISABLE_HMR is true to save CPU during agent edits.
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
