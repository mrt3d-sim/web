import { defineConfig } from 'vitest/config';

const config = defineConfig({
  test: { include: ['test/dist/**/*.test.ts'] },
});

export default config;
