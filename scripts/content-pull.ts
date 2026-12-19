import { createHash } from 'node:crypto';
import { writeFileSync } from 'node:fs';

// Relative to the package root, where pnpm runs its scripts.
const FILE = 'src/content/bundle.json';
const preview = process.argv.includes('--preview');
const base = process.env['CMS_URL']?.trim().replace(/\/+$/, '');
const key = process.env['CMS_PREVIEW_KEY']?.trim();
const path = preview ? '/api/v1/preview' : '/api/v1/releases/latest';

function fail(message: string): never {
  console.error(`content-pull: ${message}; ${FILE} is unchanged`);
  process.exit(1);
}

if (!base) {
  console.log('content-pull: CMS_URL is not set, nothing to do');
  process.exit(0);
}
if (preview && !key) fail('--preview needs CMS_PREVIEW_KEY');

// Only the code of an error is printed: its message can quote the key.
const reason = (error: unknown): string => {
  const { name, cause } = error as Error;
  return (cause as { code?: string } | undefined)?.code ?? name;
};

async function pull(): Promise<{ status: number; etag: string | null; bytes: Uint8Array }> {
  const response = await fetch(base + path, {
    headers: preview ? { Authorization: `Bearer ${key}` } : {},
    redirect: 'manual',
    signal: AbortSignal.timeout(10_000),
  });
  return { status: response.status, etag: response.headers.get('etag'), bytes: new Uint8Array(await response.arrayBuffer()) };
}

function schemaVersion(bytes: Uint8Array): unknown {
  try {
    return (JSON.parse(new TextDecoder().decode(bytes)) as { schema_version?: unknown } | null)?.schema_version;
  } catch {
    return fail(`${path} did not answer with JSON`);
  }
}

const { status, etag, bytes } = await pull().catch((error: unknown) => fail(`no answer from CMS_URL (${reason(error)})`));

if (status !== 200) fail(`${path} answered ${status}, not 200`);
if (schemaVersion(bytes) !== 2) fail('schema_version is not 2');
if (!preview && etag !== `"${createHash('sha256').update(bytes).digest('hex')}"`) fail('the sha256 of the release is not its ETag');

writeFileSync(FILE, bytes);
console.log(`content-pull: wrote ${path} to ${FILE}`);
if (preview) console.warn(`content-pull: WARNING: these are drafts, do not commit them; to undo: git checkout ${FILE}`);
