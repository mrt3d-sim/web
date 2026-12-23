import type { APIRoute } from 'astro';
import { alternates, BUILT, PAGES } from '../i18n/addresses';
import { LANGS } from '../i18n/lang';

export const GET: APIRoute = ({ site }) => {
  const urls = BUILT.flatMap((key) => {
    const links = alternates(key, site).map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`).join('\n');
    return LANGS.map((lang) => `  <url>\n    <loc>${new URL(PAGES[key][lang], site).href}</loc>\n${links}\n  </url>`);
  });
  return new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls.join('\n')}
</urlset>
`);
};
