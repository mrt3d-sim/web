export type AppLinks = { dashboard: string; viewer: string; apiDocs: string };

const SPEC = [
  ['dashboard', 'PUBLIC_DASHBOARD_URL', 'http://localhost:5173'],
  ['viewer', 'PUBLIC_VIEWER_URL', 'http://localhost:5174'],
  ['apiDocs', 'PUBLIC_API_DOCS_URL', 'http://localhost:4322'],
] as const;

function parse(name: string, raw: string | undefined, fallback: string): string {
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

export function readLinks(env: Record<string, string | undefined>): AppLinks {
  const out = {} as AppLinks;
  for (const [key, name, fallback] of SPEC) out[key] = parse(name, env[name], fallback);
  return out;
}
