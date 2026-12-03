/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react-swc';

export default defineConfig({
  plugins: [react()],
  // one React for the tests too: a linked HDS lib (ensure-links.js) would otherwise bring its own copy
  resolve: { dedupe: ['react', 'react-dom', 'hds-lib', 'hds-feminine-cycle-ui'] },
  build: {
    outDir: 'js',
    lib: {
      entry: { index: 'src/index.ts', creighton: 'src/creighton/index.ts', curation: 'src/curation/index.ts', session: 'src/session/index.ts', score: 'src/score/index.ts' },
      formats: ['es', 'cjs'],
      fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`
    },
    rollupOptions: {
      // the peer dependencies: the host's one copy, never a second one in the bundle
      external: ['react', 'react-dom', 'react/jsx-runtime', 'hds-lib', /^hds-forms-js(\/|$)/, /^hds-feminine-cycle-ui(\/|$)/, /^pdfjs-dist(\/|$)/]
    }
  },
  test: {
    environment: 'happy-dom',
    setupFiles: ['./tests/setup.ts'],
    server: { deps: { inline: ['hds-feminine-cycle-ui', 'hds-forms-js'] } }
  }
});
