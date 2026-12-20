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
});
