import { createHash } from 'node:crypto';
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DIST = join(import.meta.dirname, '..', '..', 'dist');
const DISCLAIMER_ID = 'Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.';
const DISCLAIMER_EN = 'Concept/demo — not an official MRT Jakarta product; data simulated.';

const walk = (dir: string): string[] =>
  readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    return statSync(path).isDirectory() ? walk(path) : [path];
  });

const files = existsSync(DIST) ? walk(DIST) : [];
const html = files.filter((f) => extname(f) === '.html');
const js = files.filter((f) => ['.js', '.mjs'].includes(extname(f)));
const css = files.filter((f) => extname(f) === '.css');
const own = [...html, ...css, ...js];
const read = (f: string) => readFileSync(f, 'utf8');
const index = existsSync(join(DIST, 'index.html')) ? read(join(DIST, 'index.html')) : '';

describe('dist output (WEB-07, NFR-17)', () => {
  it('has index.html and healthz', () => {
    expect(existsSync(join(DIST, 'index.html'))).toBe(true);
    expect(read(join(DIST, 'healthz')).trim()).toBe('ok');
  });

  it('names the bundle it was built from by its sha256, for cms (ADR 0016)', () => {
    const bundle = readFileSync(join(DIST, '..', 'src/content/bundle.json'));
    expect(read(join(DIST, 'bundle.sha256'))).toBe(createHash('sha256').update(bundle).digest('hex'));
  });

  it('ships the favicon, touch icon and social image, and points the page at them', () => {
    for (const f of ['favicon.svg', 'favicon-32.png', 'apple-touch-icon.png', 'og.png']) expect(existsSync(join(DIST, f)), f).toBe(true);
    expect(index).toMatch(/<link rel="icon" href="\/favicon\.svg" type="image\/svg\+xml"/);
    expect(index).toMatch(/<meta property="og:image" content="http:\/\/localhost:4321\/og\.png"/);
  });

  it('serves the hero clip locally per theme in two sizes, at most 6 MB each', () => {
    for (const f of ['hero-light-1600.mp4', 'hero-light-1080.mp4', 'hero-dark-1600.mp4', 'hero-dark-1080.mp4']) {
      const path = join(DIST, 'capture', f);
      expect(existsSync(path), f).toBe(true);
      expect(statSync(path).size, f).toBeLessThanOrEqual(6_000_000);
    }
  });

  it('has the splash inline: no player, no wasm, no lottie file or reference (decisions 168, 189)', () => {
    expect(index).toMatch(/class="splash"[\s\S]*<svg class="mark"/);
    expect(files.filter((f) => /\.(wasm|lottie)$/.test(f))).toEqual([]);
    for (const f of own) expect(read(f), f).not.toMatch(/lottie/i);
  });

  it('has a 404 page with the disclaimers and a way home, served by httpd', () => {
    const page = read(join(DIST, '404.html'));
    for (const text of [DISCLAIMER_ID, DISCLAIMER_EN]) expect(page).toContain(text);
    expect(page).toMatch(/<a class="home"[^>]* href="\/"/);
    expect(read(join(DIST, '..', 'httpd.conf'))).toMatch(/^E404:\/www\/404\.html$/m);
  });

  it('is Indonesian by default with disclaimers in raw HTML', () => {
    expect(index).toContain('<html lang="id"');
    expect(index).toContain(DISCLAIMER_ID);
    expect(index).toContain(DISCLAIMER_EN);
  });

  it('sets theme and language in the head before any stylesheet (no flash)', () => {
    const script = index.indexOf("localStorage.getItem('theme')");
    expect(script).toBeGreaterThan(-1);
    expect(index.indexOf("localStorage.getItem('lang')")).toBeGreaterThan(-1);
    const firstCss = index.search(/<link[^>]+rel="?stylesheet|<style(?![^>]*>\.splash)/);
    expect(firstCss).toBeGreaterThan(-1);
    expect(script).toBeLessThan(firstCss);
  });

  it('self-hosts Archivo and Sometype Mono and no other font', () => {
    const fonts = files.filter((f) => /\.(woff2?|ttf|otf)$/.test(f)).map((f) => f.split('/').pop()!);
    for (const name of ['archivo-latin-', 'sometype-mono-latin-']) expect(fonts.some((f) => f.startsWith(name)), name).toBe(true);
    for (const f of fonts) expect(f).toMatch(/^(archivo|sometype-mono)-/);
  });

  it('has no WebSocket, XHR, backend port or API path in any file', () => {
    for (const f of own) {
      const text = read(f);
      expect(text, f).not.toMatch(/new\s+WebSocket/);
      expect(text, f).not.toContain('XMLHttpRequest');
      expect(text, f).not.toContain(':8080');
      expect(text, f).not.toContain('/api/v1');
      expect(text, f).not.toContain('jakartamrt.co.id/api');
    }
  });

  it('has no fetch in HTML or CSS; bundles only fetch same-origin literals', () => {
    for (const f of [...html, ...css]) expect(read(f), f).not.toContain('fetch(');
    for (const f of js) {
      const text = read(f);
      expect(text, f).not.toMatch(/fetch\(\s*["'`]https?:/);
    }
  });

  it('loads no resource from another origin', () => {
    expect(index).not.toMatch(/<script[^>]+src=["']?(https?:)?\/\//i);
    // A canonical link is an address, not a resource.
    expect(index).not.toMatch(/<link(?! rel="canonical")[^>]+href=["']?(https?:)?\/\//i);
    expect(index).not.toMatch(/<img[^>]+src=["']?(https?:)?\/\//i);
    for (const f of [...html, ...css, ...js]) {
      const text = read(f);
      expect(text, f).not.toContain('fonts.googleapis');
      expect(text, f).not.toContain('fonts.gstatic');
    }
    for (const f of css) expect(read(f), f).not.toMatch(/url\(\s*["']?https?:/);
  });

  it('only references jakartamrt.co.id as anchor hrefs', () => {
    for (const f of html) {
      const stripped = read(f).replace(/href="https:\/\/(www|bisnis)\.jakartamrt\.co\.id\/[^"]*"/g, '');
      expect(stripped, f).not.toContain('jakartamrt.co.id');
    }
    for (const f of [...css, ...js]) expect(read(f), f).not.toContain('jakartamrt.co.id');
  });
});
