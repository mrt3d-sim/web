import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { createServer, type IncomingMessage, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';

const SCRIPT = resolve('scripts/content-pull.ts');
const KEY = 'example-preview-key';
// Odd spacing and no final newline, so a rewritten file would differ from the response.
const BUNDLE = '{"schema_version":2,  "texts":{"hero.title":{"id":"Stasiun ×","en":"Station ×"}}}';
const etag = (body: string) => `"${createHash('sha256').update(body).digest('hex')}"`;

type Answer = { status?: number; headers?: Record<string, string>; body?: string };

let dir: string;
let server: Server;
let url: string;
let answer: Answer;
let requests: IncomingMessage[];

const written = () => readFileSync(join(dir, 'src/content/bundle.json'), 'utf8');

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), 'content-pull-'));
  mkdirSync(join(dir, 'src/content'), { recursive: true });
  writeFileSync(join(dir, 'src/content/bundle.json'), 'old');
  answer = { headers: { ETag: etag(BUNDLE) } };
  requests = [];
  server = createServer((request, response) => {
    requests.push(request);
    response.writeHead(answer.status ?? 200, answer.headers).end(answer.body ?? BUNDLE);
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

afterEach(() => {
  server.closeAllConnections();
  server.close();
  rmSync(dir, { recursive: true });
});

function run(env: Record<string, string>, ...args: string[]): Promise<{ status: number | null; output: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, ...args], { cwd: dir, env: { PATH: process.env['PATH'], ...env } });
    let output = '';
    for (const stream of [child.stdout, child.stderr]) stream.on('data', (chunk: Buffer) => (output += chunk.toString()));
    child.on('close', (status) => done({ status, output }));
  });
}

describe('content:pull', () => {
  it('writes the bytes of the latest release unchanged, without sending the preview key', async () => {
    const { status } = await run({ CMS_URL: `${url}/`, CMS_PREVIEW_KEY: KEY });
    expect(status).toBe(0);
    expect(written()).toBe(BUNDLE);
    expect(requests.map((r) => r.url)).toEqual(['/api/v1/releases/latest']);
    expect(requests[0]!.headers.authorization).toBeUndefined();
  });

  it('does nothing without CMS_URL', async () => {
    const { status, output } = await run({ CMS_URL: ' ' });
    expect(status).toBe(0);
    expect(output).toContain('CMS_URL is not set');
    expect(written()).toBe('old');
  });

  it.each<[string, Answer, RegExp]>([
    ['a wrong hash', { headers: { ETag: etag('other') } }, /sha256/],
    ['no ETag', { headers: {} }, /sha256/],
    ['another status', { status: 404, body: '{"reason":"no_release"}' }, /answered 404/],
    ['a redirect', { status: 302, headers: { Location: '/healthz' } }, /answered 302/],
    ['an earlier schema version', { body: '{"schema_version":1}', headers: { ETag: etag('{"schema_version":1}') } }, /schema_version/],
    ['no JSON', { body: '<html>', headers: { ETag: etag('<html>') } }, /JSON/],
  ])('writes nothing for %s', async (_, wrong, message) => {
    answer = wrong;
    const { status, output } = await run({ CMS_URL: url });
    expect(status).toBe(1);
    expect(output).toMatch(message);
    expect(written()).toBe('old');
  });

  it('writes nothing when the cms does not answer', async () => {
    const { status, output } = await run({ CMS_URL: 'http://127.0.0.1:1' });
    expect(status).toBe(1);
    expect(output).toContain('no answer from CMS_URL');
    expect(written()).toBe('old');
  });

  it('--preview sends the key, never prints it and warns about drafts', async () => {
    answer = {};
    const { status, output } = await run({ CMS_URL: url, CMS_PREVIEW_KEY: KEY }, '--preview');
    expect(status).toBe(0);
    expect(written()).toBe(BUNDLE);
    expect(requests.map((r) => r.url)).toEqual(['/api/v1/preview']);
    expect(requests[0]!.headers.authorization).toBe(`Bearer ${KEY}`);
    expect(output).toContain('do not commit');
    expect(output).not.toContain(KEY);
  });

  it('--preview never prints the key when it fails', async () => {
    answer = { status: 401 };
    // The second key is not a valid header value; Node quotes it in its own error.
    for (const key of [KEY, `${KEY}\n${KEY}`]) {
      const { status, output } = await run({ CMS_URL: url, CMS_PREVIEW_KEY: key }, '--preview');
      expect(status).toBe(1);
      expect(output).not.toContain(KEY);
    }
    const { status, output } = await run({ CMS_URL: url }, '--preview');
    expect(status).toBe(1);
    expect(output).toContain('CMS_PREVIEW_KEY');
    expect(written()).toBe('old');
  });
});
