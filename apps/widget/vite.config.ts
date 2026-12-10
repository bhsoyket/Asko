import preact from '@preact/preset-vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  plugins: [preact()],
  build: {
    target: 'es2020',
    lib: {
      entry: 'src/main.tsx',
      formats: ['iife'],
      name: 'AskoWidget',
      fileName: () => 'asko-widget.js',
    },
  },
  test: { environment: 'happy-dom' },
});
