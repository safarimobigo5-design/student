import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import {defineConfig} from 'vite';

export default defineConfig(() => {
  return {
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
      {
        name: 'strip-crossorigin-for-proxy',
        apply: 'build',
        transformIndexHtml(html: string) {
          return html.replace(
            /(<(?:script|link)\b[^>]*?)\s+crossorigin(?:="[^"]*")?([^>]*?(?:src|href)="\/assets\/)/gi,
            '$1$2',
          );
        },
      },
      {
        name: 'inline-built-css',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) return;
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const htmlPath = path.join(distDir, 'index.html');
          if (!fs.existsSync(htmlPath)) return;
          let html = fs.readFileSync(htmlPath, 'utf8');
          const cssLinkRe = /<link\b[^>]*rel=["']stylesheet["'][^>]*href=["'](\/assets\/[^"']+\.css)["'][^>]*>/gi;
          let changed = false;
          html = html.replace(cssLinkRe, (fullTag, hrefPath: string) => {
            const rel = hrefPath.replace(/^\/+/, '');
            const cssFile = path.resolve(distDir, rel);
            if (!cssFile.startsWith(distDir) || !fs.existsSync(cssFile)) {
              return fullTag;
            }
            const cssText = fs.readFileSync(cssFile, 'utf8').replace(/<\/style/gi, '<\\/style');
            changed = true;
            return `<style>${cssText}</style>`;
          });
          if (changed) {
            fs.writeFileSync(htmlPath, html, 'utf8');
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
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
