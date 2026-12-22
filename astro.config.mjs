import { existsSync, readFileSync } from 'node:fs';
import { parseEnv } from 'node:util';
import { defineConfig } from 'astro/config';
import { readSite } from './src/config/links.ts';

// Astro loads .env after this file.
const dotenv = existsSync('.env') ? parseEnv(readFileSync('.env', 'utf8')) : {};

export default defineConfig({
  output: 'static',
  site: readSite({ ...dotenv, ...process.env }),
  server: { port: 4321 },
  // `/` is Indonesian, `/en/` English; every component reads its language from `Astro.currentLocale` (WEB-13).
  i18n: { defaultLocale: 'id', locales: ['id', 'en'] },
  // Scripts by hash in a meta tag of each page, so a rebuild from cms keeps them right. Styles stay open: the graph places its blocks with `style`.
  security: { csp: { styleDirective: { resources: ["'self'", "'unsafe-inline'"] } } },
});
