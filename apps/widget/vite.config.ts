import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [preact()],
  // The widget calls the address its script came from. Here that is this server.
  server: { proxy: { '/api': 'http://127.0.0.1:4000' } },
  build: {
    target: 'es2020',
    lib: {
      entry: 'src/main.tsx',
      formats: ['iife'],
      // Vite asks for a name, but main.tsx exports nothing, so no global is made.
      name: 'AskoWidget',
      fileName: () => 'asko-widget.js',
    },
  },
  test: { environment: 'happy-dom' },
});
