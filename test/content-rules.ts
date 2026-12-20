import type { Lang } from '../src/i18n/lang';
import shared from './content-rules.json' with { type: 'json' };

const { rules } = shared;
export type Pair = Record<Lang, string>;
export type RuleName = keyof typeof rules;

const PLACEHOLDER = /\{[A-Za-z0-9_]+\}/g;
const invisible = rules.not_plain.invisible.map((range) => range.replace(/[0-9A-F]+/g, (code) => `\\u{${code}}`)).join('');
const NOT_PLAIN = new RegExp(`[\\p{Cc}${invisible}]|<[A-Za-z/!?]`, 'u');

const hasPart = (text: string, parts: string[]) => parts.some((part) => text.toLowerCase().includes(part));
const hasWords = (text: string, words: string[]) => hasPart(` ${text.replace(/[^\p{Alphabetic}\p{N}]/gu, ' ')} `, words.map((word) => ` ${word} `));
const placeholders = (text: string) => (text.match(PLACEHOLDER) ?? []).sort().join();

/** Whether a text in both languages breaks a rule; the `about` of each rule in content-rules.json says what it means. */
const BREAKS: Record<RuleName, (pair: Pair) => boolean> = {
  empty: either((text) => !text.trim()),
  not_plain: either((text) => NOT_PLAIN.test(text)),
  official_claim: either((text) => hasWords(text, rules.official_claim.words)),
  denied: either((text) => hasWords(text, rules.denied.words)),
  live_claim: either((text) => hasPart(text, rules.live_claim.parts)),
  space_before_mark: either((text) => [...rules.space_before_mark.marks].some((mark) => text.split(mark).slice(0, -1).some((before) => /\s$/.test(before)))),
  headway: ({ id }) => hasPart(id, rules.headway.parts),
  placeholders: ({ id, en }) => placeholders(id) !== placeholders(en),
  fact_time: ({ id, en }) => /\d:\d/.test(id) || /\d\d\.\d\d/.test(en),
  superseded: either((text) => hasPart(text, rules.superseded.parts)),
};

function either(breaks: (text: string) => boolean) {
  return ({ id, en }: Pair) => breaks(id) || breaks(en);
}

export const RULES = Object.keys(BREAKS) as RuleName[];
const OF_FACTS: RuleName[] = ['fact_time', 'superseded'];

/** The rules a text breaks. `fact` for a part of a station fact that has rules of its own. */
export function broken(pair: Pair, fact?: 'label' | 'value'): RuleName[] {
  const applies = (rule: RuleName) => !OF_FACTS.includes(rule) || fact === 'value' || (fact === 'label' && rule === 'superseded');
  return RULES.filter((rule) => applies(rule) && BREAKS[rule](pair));
}
