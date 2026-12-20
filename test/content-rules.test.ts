import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { broken, RULES } from './content-rules';
import shared from './content-rules.json' with { type: 'json' };

const CONTRACT = new URL('../../platform/contracts/cms/content-rules.json', import.meta.url);

// `cms` runs the same cases, so a text that its admin accepts is one that these tests accept (decision 281).
describe('shared content rules', () => {
  it.skipIf(!existsSync(CONTRACT))('are the ones of the contract', () => {
    const copy = readFileSync(new URL('./content-rules.json', import.meta.url), 'utf8');
    expect(copy, 'drift: cp ../platform/contracts/cms/content-rules.json test/').toBe(readFileSync(CONTRACT, 'utf8'));
  });

  it('are all checked here', () => {
    expect([...RULES].sort()).toEqual(Object.keys(shared.rules).sort());
  });

  it.each(shared.cases)('judge a text: $id | $en', ({ broken: expected, ...pair }) => {
    expect(broken(pair).sort()).toEqual([...expected].sort());
  });

  it.each(shared.fact_value_cases)('judge the value of a fact: $id | $en', ({ broken: expected, ...pair }) => {
    expect(broken(pair, 'value').sort()).toEqual([...expected].sort());
  });
});
