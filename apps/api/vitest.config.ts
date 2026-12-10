import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['src/**/*.spec.ts'],
    globalSetup: './test/global-setup.ts',
    // The specs share one test database.
    fileParallelism: false,
  },
});
