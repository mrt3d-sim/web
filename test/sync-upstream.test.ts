import { spawnSync } from 'node:child_process';
import { describe, expect, it } from 'vitest';

describe('sync-upstream', () => {
  it('--check passes against the siblings', () => {
    const r = spawnSync('node', ['scripts/sync-upstream.ts', '--check'], { encoding: 'utf8' });
    expect(r.stderr).toBe('');
    expect(r.status).toBe(0);
  });
});
