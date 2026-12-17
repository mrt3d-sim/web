import { defineConfig, devices } from '@playwright/test';

// Not 4321: compose serves the last built image there.
const PORT = Number(process.env['PW_MOCK_PORT'] ?? 4331);
const baseURL = `http://localhost:${PORT}`;

export default defineConfig({
  testDir: 'e2e',
  reporter: 'list',
  use: { baseURL },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: {
    command: `pnpm exec astro preview --ignore-lock --port ${PORT}`,
    url: baseURL,
    // Never test against a server this run did not start.
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
