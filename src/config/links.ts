import type { LinkTarget } from '../content/content';

export const SOURCE = 'https://github.com/mrt3d-sim';
export const DISCUSSIONS = 'https://github.com/mrt3d-sim/.github/discussions';
export const CLOUDFLARE_PRIVACY = 'https://www.cloudflare.com/turnstile-privacy-policy/';
export const RUN_GUIDE = 'https://github.com/mrt3d-sim/.github/blob/main/profile/README.md#try-it';

type AppId = Extract<LinkTarget, { app: unknown }>['app'];
export type AppLinks = Record<AppId, string>;

const SPEC = [
  ['dashboard', 'PUBLIC_DASHBOARD_URL', 'http://localhost:5173'],
  ['viewer', 'PUBLIC_VIEWER_URL', 'http://localhost:5174'],
  ['api-docs', 'PUBLIC_API_DOCS_URL', 'http://localhost:4322'],
  ['cms', 'PUBLIC_CMS_URL', 'http://localhost:8082'],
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

/** Decision 284: the address of this site, for the absolute links in the head. */
export function readSite(env: Record<string, string | undefined>): string {
  const value = parse('PUBLIC_WEB_URL', env['PUBLIC_WEB_URL'], 'http://localhost:4321', false);
  const { href, origin } = new URL(value);
  if (href !== `${origin}/`) throw new Error(`PUBLIC_WEB_URL must be an address without a path, got: ${value}`);
  return value;
}

const LOCAL_HOSTS = ['localhost', '127.0.0.1', '[::1]'];

/** Decision 256: texts about a local computer are in the page only when an app runs there; an unset address is the local default. */
export function isLocal(links: AppLinks): boolean {
  return Object.values(links).some((url) => LOCAL_HOSTS.includes(new URL(url).hostname));
}

/** An address of the bundle; a place on the landing page (`/`, `/#facts`) is one on `home`, the page in the language of the link (WEB-13). */
export const linkOnSite = (href: string, home: string) => href.replace(/^\/(?=[#?]|$)/, home);

/** Where a link of the bundle goes. */
export function linkAttrs(target: LinkTarget, links: AppLinks, home: string): { href: string; 'data-app-link'?: string } {
  if ('app' in target) return { href: links[target.app], 'data-app-link': links[target.app] };
  return { href: linkOnSite(target.href, home) };
}

/** Decision 144: a link to another app carries the current theme and language, which that app stores and strips. */
export function carryPrefs(href: string, theme: string, lang: string): string {
  const url = new URL(href);
  url.searchParams.set('theme', theme);
  url.searchParams.set('lang', lang);
  return url.href;
}
