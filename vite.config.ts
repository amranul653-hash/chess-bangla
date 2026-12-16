import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

export default defineConfig(({mode}) => {
  const isCrazyGames =
    mode === 'crazygames' || process.env.VITE_PLATFORM === 'crazygames';
  const outDirName = isCrazyGames ? 'dist-crazygames' : 'dist';

  return {
    base: isCrazyGames ? './' : '/',
    define: {
      'import.meta.env.VITE_PLATFORM': JSON.stringify(
        isCrazyGames ? 'crazygames' : process.env.VITE_PLATFORM || 'web'
      ),
    },
    build: {
      outDir: outDirName,
      emptyOutDir: true,
    },
    plugins: [
      react(),
      tailwindcss(),
      ...(!isCrazyGames
        ? [
            VitePWA({
              strategies: 'injectManifest',
              srcDir: 'src',
              filename: 'sw.js',
              registerType: 'autoUpdate',
              injectRegister: false,
              manifest: false,
              includeAssets: [
                'manifest.webmanifest',
                'offline.html',
                'icon.svg',
                'apple-touch-icon.png',
                'pwa-192x192.png',
                'pwa-512x512.png',
                'pwa-maskable-512x512.png',
              ],
              injectManifest: {
                globPatterns: [
                  '**/*.{js,css,html,ico,png,svg,woff,woff2,webmanifest,wasm}',
                ],
                maximumFileSizeToCacheInBytes: 10 * 1024 * 1024,
              },
              devOptions: {
                enabled: true,
                type: 'classic',
              },
            }),
          ]
        : [
            {
              name: 'crazygames-html-transform',
              resolveId(id: string) {
                if (id === 'virtual:pwa-register') {
                  return '\0virtual:pwa-register';
                }
                return null;
              },
              load(id: string) {
                if (id === '\0virtual:pwa-register') {
                  return 'export function registerSW() { return () => Promise.resolve(); }';
                }
                return null;
              },
              transformIndexHtml(html: string) {
                return html
                  .replace('<html lang="bn"', '<html lang="en"')
                  .replace(
                    /<title>[\s\S]*?<\/title>/,
                    '<title>Chess Bangla — Play &amp; Learn Chess</title>'
                  )
                  .replace(/\s*<link rel="manifest"[^>]*>/g, '')
                  .replace(/\s*<link rel="(?:icon|apple-touch-icon)"[^>]*>/g, '')
                  .replace(
                    '</head>',
                    '    <script src="https://sdk.crazygames.com/crazygames-sdk-v2.js"></script>\n  </head>'
                  );
              },
            },
          ]),
      // Copies src/assets into dist/ (or dist-crazygames/) so relative asset
      // URLs still resolve cleanly in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(__dirname, outDirName);
          const srcAssets = path.resolve(__dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, {recursive: true, force: true});
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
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
