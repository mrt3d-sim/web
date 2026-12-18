export const SOURCE = 'https://github.com/mrt3d-sim';
export const RUN_GUIDE = 'https://github.com/mrt3d-sim/.github/blob/main/profile/README.md#try-it';

export type AppLinks = { dashboard: string; viewer: string; apiDocs: string };

const SPEC = [
  ['dashboard', 'PUBLIC_DASHBOARD_URL', 'http://localhost:5173'],
  ['viewer', 'PUBLIC_VIEWER_URL', 'http://localhost:5174'],
  ['apiDocs', 'PUBLIC_API_DOCS_URL', 'http://localhost:4322'],
] as const;

function parse(name: string, raw: string | undefined, fallback: string, production: boolean): string {
  if (production && !raw?.trim()) {
    throw new Error(`${name} is unset; a production build needs an explicit URL (see .env.example)`);
  }
  const value = raw?.trim() || fallback;
  let url: URL;
  try {
    url = new URL(value);
  } catch {
    throw new Error(`${name} must be an http(s) URL, got: ${value}`);
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new Error(`${name} must be an http(s) URL, got: ${value}`);
  }
  return value;
}

export function readLinks(env: Record<string, string | undefined>, production = false): AppLinks {
  const out = {} as AppLinks;
  for (const [key, name, fallback] of SPEC) out[key] = parse(name, env[name], fallback, production);
  return out;
}

/** Decision 144: a link to another app carries the current theme and language, which that app stores and strips. */
export function carryPrefs(href: string, theme: string, lang: string): string {
  const url = new URL(href);
  url.searchParams.set('theme', theme);
  url.searchParams.set('lang', lang);
  return url.href;
}
