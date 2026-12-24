import type { components } from '../content/schema';
import type { Lang } from '../i18n/lang';

type Schemas = components['schemas'];
export type Kind = Schemas['FeedbackKind'];
export type App = Schemas['FeedbackApp'];
export type View = Schemas['FeedbackView'];

// The values and patterns of ../platform/contracts/cms/openapi.yaml; test/feedback-values.test.ts compares them.
export const KINDS: readonly Kind[] = ['looks_wrong', 'bug', 'idea', 'criticism', 'praise', 'other'];
export const APPS: readonly App[] = ['web', 'viewer', 'dashboard', 'api-docs', 'other'];
export const PATTERNS = {
  floor: /^[a-z0-9-]{1,20}$/,
  camera: /^-?[0-9]{1,4}(\.[0-9]{1,2})?(,-?[0-9]{1,4}(\.[0-9]{1,2})?){5}$/,
  version: /^[A-Za-z0-9.-]{1,40}$/,
  email: /^[!-?A-~]+@[!-?A-~]+$/,
  reference: /^[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}-[2-9A-HJKMNP-Z]{4}$/,
};
/** Cloudflare Turnstile: its script and its frame. */
export const TURNSTILE = 'https://challenges.cloudflare.com';
export const LIMITS = { message: 2000, name: 80, email: 254, sim_time: 4102444800 };

/**
 * What the link "Report this view" of the 3D view brings, and the query without it. The address can be written by anybody,
 * so a value that does not keep to the contract is left out.
 */
export function readReport(search: string): { kind?: Kind; app?: App; view?: View; rest: string } {
  const q = new URLSearchParams(search);
  const take = (name: string) => {
    const value = q.get(name) ?? '';
    q.delete(name);
    return value;
  };
  const [kind, app, sim_time] = [take('kind'), take('app'), take('sim_time')];
  const view: View = {};
  for (const name of ['floor', 'camera', 'version'] as const) {
    const value = take(name);
    if (PATTERNS[name].test(value)) view[name] = value;
  }
  if (/^\d{1,10}$/.test(sim_time) && Number(sim_time) <= LIMITS.sim_time) view.sim_time = Number(sim_time);
  const rest = q.toString();
  return {
    kind: KINDS.find((k) => k === kind),
    app: APPS.find((a) => a === app),
    view: Object.keys(view).length > 0 ? view : undefined,
    rest: rest && `?${rest}`,
  };
}

/** The code as it is stored, from what somebody typed: small letters, spaces and missing dashes are fine. */
export function readReference(typed: string): string | undefined {
  const reference = (typed.toUpperCase().match(/[0-9A-Z]/g) ?? []).join('').replace(/^(.{4})(.{4})(.{4})$/, '$1-$2-$3');
  return PATTERNS.reference.test(reference) ? reference : undefined;
}

/** Text as cms counts and accepts it: trimmed, and without control characters except line breaks. */
export const plain = (text: string) => text.replace(/[^\P{Cc}\n]/gu, ' ').trim();
export const length = (text: string) => [...text].length;

/** Seconds of `Retry-After` in words, rounded up to a whole unit. */
export function inWords(seconds: number, lang: Lang): string {
  const [n, unit] = seconds < 60 ? [seconds, 'second'] : seconds < 3600 ? [seconds / 60, 'minute'] : [seconds / 3600, 'hour'];
  return new Intl.NumberFormat(lang, { style: 'unit', unit, unitDisplay: 'long' }).format(Math.ceil(n));
}
