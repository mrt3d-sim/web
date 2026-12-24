import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { APPS, inWords, KINDS, length, LIMITS, PATTERNS, plain, readReference, readReport } from '../src/scripts/feedback-values';

const CONTRACT = new URL('../../platform/contracts/cms/openapi.yaml', import.meta.url);

describe('the values of the form', () => {
  it.skipIf(!existsSync(CONTRACT))('are the ones of the contract', () => {
    const contract = readFileSync(CONTRACT, 'utf8');
    for (const values of [KINDS, APPS]) expect(contract).toContain(`enum: [${values.join(', ')}]`);
    for (const [name, pattern] of Object.entries(PATTERNS)) expect(contract, name).toContain(`pattern: '${pattern.source}'`);
    const schema = (name: string) => new RegExp(`^ {4}${name}:\\n(?: {5,}.*\\n)+`, 'm').exec(contract)![0];
    const limit = (text: string, field: string, key: string) => Number(new RegExp(`^ {8}${field}:\\n(?: {9,}.*\\n)*? {10}${key}: (\\d+)`, 'm').exec(text)![1]);
    const [feedback, view] = [schema('Feedback'), schema('FeedbackView')];
    expect({
      message: limit(feedback, 'message', 'maxLength'),
      name: limit(feedback, 'name', 'maxLength'),
      email: limit(feedback, 'email', 'maxLength'),
      sim_time: limit(view, 'sim_time', 'maximum'),
    }).toEqual(LIMITS);
  });
});

describe('readReport: the link "Report this view" of the 3D view', () => {
  const REPORT = '?kind=looks_wrong&app=viewer&floor=concourse&camera=12.5,3.2,-40,12.5,1.4,-52&sim_time=1766363700&version=a5b3975';

  it('takes over what keeps to the contract, and leaves the rest of the query', () => {
    expect(readReport(REPORT)).toEqual({
      kind: 'looks_wrong',
      app: 'viewer',
      view: { floor: 'concourse', camera: '12.5,3.2,-40,12.5,1.4,-52', sim_time: 1766363700, version: 'a5b3975' },
      rest: '',
    });
    expect(readReport(`${REPORT}&other=1`).rest).toBe('?other=1');
    expect(readReport('?floor=platform')).toEqual({ kind: undefined, app: undefined, view: { floor: 'platform' }, rest: '' });
  });

  it.each([
    ['', ''],
    ['?kind=spam&app=toString&floor=<b>x</b>&camera=1,2,3&sim_time=now&version=a b', ''],
    ['?floor=CONCOURSE&camera=12.5,3.2,-40,12.5,1.4,-52,1&sim_time=-1&version=%0Aa5b3975', ''],
    [`?floor=${'a'.repeat(21)}&camera=12345,0,0,0,0,0&sim_time=4102444801&version=${'a'.repeat(41)}`, ''],
    ['?floor=concourse%0A&camera=1.234,0,0,0,0,0&sim_time=1e9&version=', ''],
    ['?floor=&sim_time=&other=%3Cimg%3E', '?other=%3Cimg%3E'],
  ])('ignores every other value: %s', (search, rest) => {
    expect(readReport(search)).toEqual({ kind: undefined, app: undefined, view: undefined, rest });
  });
});

describe('readReference: a code as somebody types it', () => {
  it.each(['K7QM-3XWD-9FHT', 'k7qm3xwd9fht', ' K7QM 3XWD 9FHT ', 'k7qm–3xwd–9fht'])('takes %s', (typed) => expect(readReference(typed)).toBe('K7QM-3XWD-9FHT'));
  // I, L, O, 0 and 1 are in no code.
  it.each(['', 'K7QM-3XWD', 'K7QM-3XWD-9FHTT', 'K7QM-3XWD-9FH0', 'K7QM-3XWD-9FHI', '../../../bundle'])('refuses %s', (typed) => expect(readReference(typed)).toBeUndefined());
});

describe('text as cms counts it', () => {
  it('has no spaces at its ends and no control character but a line break', () => {
    expect(plain('  satu\tdua\u0007\ntiga \n')).toBe('satu dua \ntiga');
    expect(plain(' \n\t ')).toBe('');
  });

  it('counts letters, not halves of them', () => expect([length('🚇🚇'), length('é')]).toEqual([2, 1]));
});

describe('inWords: how long to wait', () => {
  it.each([
    [1, '1 detik', '1 second'],
    [59, '59 detik', '59 seconds'],
    [60, '1 menit', '1 minute'],
    [61, '2 menit', '2 minutes'],
    [3600, '1 jam', '1 hour'],
    [80_000, '23 jam', '23 hours'],
  ])('%d s', (seconds, id, en) => expect([inWords(seconds, 'id'), inWords(seconds, 'en')]).toEqual([id, en]));
});
