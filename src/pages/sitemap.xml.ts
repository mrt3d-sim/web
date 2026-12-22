import { getAbsoluteLocaleUrl } from 'astro:i18n';
import { ALTERNATES } from '../i18n/addresses';
import { LANGS } from '../i18n/lang';

const links = ALTERNATES.map((a) => `    <xhtml:link rel="alternate" hreflang="${a.hreflang}" href="${a.href}"/>`).join('\n');
const urls = LANGS.map((lang) => `  <url>\n    <loc>${getAbsoluteLocaleUrl(lang)}</loc>\n${links}\n  </url>`).join('\n');

export const GET = () =>
  new Response(`<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${urls}
</urlset>
`);
