import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

function inlineEntryCss(): Plugin {
  return {
    name: 'wiki-parfum-inline-entry-css',
    apply: 'build',
    enforce: 'post',
    generateBundle(_options, bundle) {
      const htmlAsset = bundle['index.html'];
      if (!htmlAsset || htmlAsset.type !== 'asset' || typeof htmlAsset.source !== 'string') {
        return;
      }

      const cssEntry = Object.entries(bundle).find(
        ([fileName, chunk]) =>
          fileName.endsWith('.css') && chunk.type === 'asset' && typeof chunk.source === 'string',
      );
      if (!cssEntry) {
        return;
      }

      const [cssFileName, cssAsset] = cssEntry;
      if (cssAsset.type !== 'asset' || typeof cssAsset.source !== 'string') {
        return;
      }

      const linkRe = new RegExp(
        `<link\\s+rel="stylesheet"[^>]*href="/?${cssFileName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}"[^>]*>`,
      );
      if (!linkRe.test(htmlAsset.source)) {
        return;
      }

      htmlAsset.source = htmlAsset.source.replace(
        linkRe,
        () => `<style>${cssAsset.source}</style>`,
      );
      delete bundle[cssFileName];
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), inlineEntryCss()],
  build: {
    // Mapas de código não vão para produção (expõem o código-fonte original).
    sourcemap: false,
    target: 'es2020',
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
            return 'react-vendor';
          }
          if (id.includes('node_modules/firebase') || id.includes('node_modules/@firebase')) {
            return 'firebase-vendor';
          }
        },
      },
    },
  },
});
