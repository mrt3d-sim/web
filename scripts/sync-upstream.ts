import { createHash } from 'node:crypto';
import { copyFileSync, existsSync, readFileSync, statSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');

const sha256 = (path: string): string => createHash('sha256').update(readFileSync(path)).digest('hex');

let failed = false;
const fail = (msg: string) => {
  console.error(`sync-upstream: ${msg}`);
  failed = true;
};

const SPLASH_LOCAL = resolve(root, 'public/splash.lottie');
const SPLASH_MANIFEST = resolve(root, '../assets/dist/manifest.json');
const SPLASH_MAX_BYTES = 300_000;
const localMarkers = JSON.parse(readFileSync(resolve(root, 'src/splash/splash-markers.json'), 'utf8')) as {
  markers: unknown;
  reducedMotionFrame: unknown;
};

function syncSplash(): void {
  if (!existsSync(SPLASH_MANIFEST)) {
    console.log(`sync-upstream: ../assets absent, skipping splash sync: ${SPLASH_MANIFEST}`);
    if (!check) return;
    if (!existsSync(SPLASH_LOCAL)) return fail(`missing local copy: ${SPLASH_LOCAL}`);
    const size = statSync(SPLASH_LOCAL).size;
    if (size > SPLASH_MAX_BYTES) fail(`splash.lottie is ${size} B, over the ${SPLASH_MAX_BYTES} B cap (NFR-11)`);
    return;
  }
  const manifest = JSON.parse(readFileSync(SPLASH_MANIFEST, 'utf8')) as {
    splash: { path: string; bytes: number; markers: unknown; reducedMotionFrame: unknown };
  };
  const { splash } = manifest;
  const from = resolve(dirname(SPLASH_MANIFEST), splash.path);
  if (!existsSync(from)) return fail(`splash file absent: ${from}`);
  if (readFileSync(from).subarray(0, 24).toString('utf8').startsWith('version https://git-lfs')) {
    return fail(`${from} is a Git LFS pointer; run \`git lfs pull\` in ../assets`);
  }
  if (check) {
    if (!existsSync(SPLASH_LOCAL)) return fail(`missing local copy: ${SPLASH_LOCAL}`);
    if (sha256(from) !== sha256(SPLASH_LOCAL)) fail(`drift (sha256 mismatch): ${SPLASH_LOCAL}; run pnpm sync:upstream`);
    const size = statSync(SPLASH_LOCAL).size;
    if (size !== splash.bytes) fail(`splash size ${size} B differs from manifest bytes ${splash.bytes}`);
    if (size > SPLASH_MAX_BYTES) fail(`splash.lottie is ${size} B, over the ${SPLASH_MAX_BYTES} B cap (NFR-11)`);
    if (JSON.stringify(splash.markers) !== JSON.stringify(localMarkers.markers)) {
      fail('manifest splash.markers differ from src/splash/splash-markers.json');
    }
    if (splash.reducedMotionFrame !== localMarkers.reducedMotionFrame) {
      fail('manifest splash.reducedMotionFrame differs from src/splash/splash-markers.json');
    }
    return;
  }
  copyFileSync(from, SPLASH_LOCAL);
  console.log(`sync-upstream: copied ${from} -> ${SPLASH_LOCAL}`);
}
syncSplash();
process.exit(failed ? 1 : 0);
