import en from './en.json';
import id from './id.json';
import type { Lang } from './lang';

export type MessageKey = keyof typeof id;

const catalogs: Record<Lang, Record<string, string>> = { id, en };

export function t(lang: Lang, key: MessageKey, params?: Record<string, string | number>): string {
  if (!Object.hasOwn(catalogs[lang], key)) throw new Error(`Unknown i18n key: ${key}`);
  const template = catalogs[lang][key]!;
  if (!params) return template;
  return template.replace(/\{(\w+)\}/g, (match, name: string) =>
    name in params ? String(params[name]) : match,
  );
}
