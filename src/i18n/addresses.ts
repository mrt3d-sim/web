import { getAbsoluteLocaleUrl } from 'astro:i18n';
import { LANGS } from './lang';

/** The page in each language, the same list in both pages and the sitemap (WEB-13). Who speaks neither gets the Indonesian one. */
export const ALTERNATES = [
  ...LANGS.map((lang) => ({ hreflang: lang, href: getAbsoluteLocaleUrl(lang) })),
  { hreflang: 'x-default', href: getAbsoluteLocaleUrl('id') },
];
