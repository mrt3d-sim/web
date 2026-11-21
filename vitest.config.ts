import { defineConfig } from 'vitest/config';

const config = defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'test/**/*.test.ts'],
    exclude: ['e2e/**', 'test/dist/**', 'node_modules/**', 'dist/**'],
  },
});

export default config;
