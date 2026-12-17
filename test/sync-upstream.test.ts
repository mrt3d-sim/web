import { spawnSync } from 'node:child_process';
import { statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

describe('sync-upstream', () => {
  it('--check passes against the siblings', () => {
    const r = spawnSync('node', ['scripts/sync-upstream.ts', '--check'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });

  it.each(['light', 'dark'])('keeps the %s splash under 300 KB', (theme) => {
    expect(statSync(`public/splash-${theme}.lottie`).size).toBeLessThanOrEqual(300_000);
  });
});
