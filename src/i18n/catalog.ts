import { texts } from '../content/content';
import en from './en.json' with { type: 'json' };
import id from './id.json' with { type: 'json' };
import type { Lang } from './lang';

/** Content keys live in the bundle, all others in the catalogs; a key is never in both. */
export type MessageKey = keyof typeof id | keyof typeof texts;

const content = (lang: Lang) => Object.fromEntries(Object.entries(texts).map(([key, text]) => [key, text[lang]]));

export const messages: Record<Lang, Record<string, string>> = {
  id: { ...id, ...content('id') },
  en: { ...en, ...content('en') },
};

export function t(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  if (!Object.hasOwn(messages[lang], key)) throw new Error(`Unknown i18n key: ${key}`);
  const template = messages[lang][key]!;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}

/** The texts of a list, in the order of the catalog. */
export const keysOf = (prefix: string) => (Object.keys(messages.id) as MessageKey[]).filter((key) => key.startsWith(prefix));
