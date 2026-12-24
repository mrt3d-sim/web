import { inLinks, type TextBlock, type TextSpan } from '../src/content/content';
import { LANGS, type Lang } from '../src/i18n/lang';
import shared from './content-rules.json' with { type: 'json' };

const { rules } = shared;
export type Pair = Record<Lang, string>;
export type RuleName = keyof typeof rules;

const SIGN_IN = new RegExp(`^(${rules.sign_in.words.join('|')})(?![\\p{Alphabetic}\\p{N}])`, 'iu');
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
  sign_in: either((text) => SIGN_IN.test(text.trim())),
  page_code: either((text) => hasPart(text, rules.page_code.parts)),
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

/** A text that has rules of its own, or is free of one; `catalog`: a message of `web`, which is no cms content. */
export type Part = 'fact label' | 'fact value' | 'card description' | 'catalog';
const applies = (rule: RuleName, part?: Part) => {
  if (rule === 'fact_time') return part === 'fact value';
  if (rule === 'superseded') return part === 'fact value' || part === 'fact label';
  return rule !== 'sign_in' || (part !== 'card description' && part !== 'catalog');
};

/** The rules a text breaks. */
export function broken(pair: Pair, part?: Part): RuleName[] {
  return RULES.filter((rule) => applies(rule, part) && BREAKS[rule](pair));
}

const linesIn = (blocks: TextBlock[]) => blocks.flatMap((block) => (block.type === 'list' ? block.items : [block.text]));
const words = (spans: TextSpan[]) => spans.map((span) => span.text).join('');
/** The words of each paragraph, heading, quote and list item. */
export const linesOf = (blocks: TextBlock[]): string[] => linesIn(blocks).map(words);
const linkWords = (blocks: TextBlock[]) => linesIn(blocks).flatMap((line) => inLinks(line).filter((run) => run.href !== undefined).map((run) => words(run.spans)));

/** The rules a formatted text breaks: each line and each link for itself, only the placeholders over the whole text. */
export function brokenRich(text: Record<Lang, TextBlock[]>): RuleName[] {
  const whole = { id: linesOf(text.id).join(' '), en: linesOf(text.en).join(' ') };
  const found = new Set(LANGS.flatMap((lang) => [...linesOf(text[lang]), ...linkWords(text[lang])].flatMap((line) => broken({ id: 'x', en: 'x', [lang]: line }))));
  found.delete('placeholders');
  for (const rule of broken(whole)) if (rule === 'placeholders' || rule === 'empty') found.add(rule);
  return [...found];
}
