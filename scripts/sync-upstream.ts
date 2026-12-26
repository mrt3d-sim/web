import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { basename, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const FILES = [
  ...['styles/tokens.css', 'styles/a11y.css', 'scripts/a11y.js'].map((copy) => ({ from: resolve(root, '../platform/design', basename(copy)), to: resolve(root, 'src', copy) })),
  ...['logo-light.png', 'logo-light.provenance.json', 'logo-dark.png', 'logo-dark.provenance.json'].map((name) => ({
    from: resolve(root, '../assets/dist/brand', name),
    to: resolve(root, 'src/assets/brand', name),
  })),
];
const check = process.argv.includes('--check');

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

let failed = false;

for (const { from, to } of FILES) {
  if (!existsSync(from)) {
    console.log(`sync-upstream: sibling file absent, skipping: ${from}`);
    continue;
  }
  if (check) {
    if (!existsSync(to)) {
      console.error(`sync-upstream: missing local copy: ${to}`);
      failed = true;
    } else if (sha256(from) !== sha256(to)) {
      console.error(`sync-upstream: drift (sha256 mismatch): ${to}; run pnpm sync:upstream`);
      failed = true;
    }
    continue;
  }
  mkdirSync(dirname(to), { recursive: true });
  copyFileSync(from, to);
  console.log(`sync-upstream: copied ${from} -> ${to}`);
}
process.exit(failed ? 1 : 0);
