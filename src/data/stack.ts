import { SOURCE } from '../config/links';

/**
 * What the simulation is built with, for the band under the hero. A thing has its logo there as soon as its file stands in
 * `src/assets/stack` (logos.ts), else its name alone. Three brands, and the Linux Foundation for OpenAPI, let us show the logo as a
 * link to them. Rules, sources and licences: stack-logos.md.
 * `height` in rem, else 1.75 and never below 24 px, which is a rule of Astro: a full square and tall letters look larger than they are.
 */
export const STACK = [
  { key: 'go', name: 'Go' },
  { key: 'rust', name: 'Rust' },
  { key: 'react', name: 'React' },
  { key: 'three', name: 'Three.js' },
  { key: 'astro', name: 'Astro', href: 'https://astro.build/' },
  { key: 'typescript', name: 'TypeScript', height: 1.6 },
  { key: 'leptos', name: 'Leptos' },
  { key: 'postgresql', name: 'PostgreSQL' },
  { key: 'rabbitmq', name: 'RabbitMQ' },
  { key: 'openapi', name: 'OpenAPI', href: 'https://www.openapis.org/' },
  { key: 'blender', name: 'Blender', href: 'https://www.blender.org/' },
  { key: 'docker', name: 'Docker' },
  { key: 'caddy', name: 'Caddy', height: 1.6 },
  { key: 'cloudflare', name: 'Cloudflare' },
  { key: 'github', name: 'GitHub', href: SOURCE, height: 1.55 },
  { key: 'claudeCode', name: 'Claude Code' },
] as const;
