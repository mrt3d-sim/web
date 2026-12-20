import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

const URLS = ['LIVE_WEB_URL', 'LIVE_DASHBOARD_URL', 'LIVE_API_DOCS_URL', 'LIVE_VIEWER_URL', 'LIVE_CMS_URL'];

/** Only lists the tests, so nothing is opened. */
const list = (urls: string[]) => {
  const env = { ...process.env, LIVE_LINKS: '1', ...Object.fromEntries(URLS.map((name) => [name, urls.includes(name) ? 'http://stack.example.test' : ''])) };
  return spawnSync('node_modules/.bin/playwright', ['test', 'e2e/live-links.spec.ts', '--list'], { encoding: 'utf8', env });
};

describe('live link test (decision 278)', () => {
  it.each(URLS)('refuses to start without %s', (name) => {
    const { status, stdout, stderr } = list(URLS.filter((other) => other !== name));
    expect(status).not.toBe(0);
    expect(stdout + stderr).toContain(`LIVE_LINKS=1 needs ${name}`);
  }, 30_000);

  it('starts when every address is given', () => {
    const { status, stdout } = list(URLS);
    expect(stdout).toContain('link-cms opens the right app');
    expect(status).toBe(0);
  }, 30_000);
});
