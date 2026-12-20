import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { texts } from '../src/content/content';
import { BAR, COLUMNS, HEIGHT, ogPicture, WIDTH, wrap } from '../src/og/picture';

// Besides the released subtitle, texts of our own, so a publish cannot turn these tests red.
const sample = {
  id: 'Stasiun bawah tanah di peramban. Satu simulasi menggerakkan kereta dan penumpang.',
  en: 'An underground station in your browser. One simulation drives the trains and the crowds.',
};
const LONGEST = 220; // of `hero.lede` in cms/src/content.rs
const fill = (text: string) => `${text} `.repeat(LONGEST).slice(0, LONGEST - 1) + '.';
const pixels = (png: Buffer) => sharp(png).removeAlpha().raw().toBuffer();
const blank = { id: '', en: '' };

const { id, en } = COLUMNS;
const inside = (box: typeof id, x: number, y: number) => x >= box.x && x < box.x + box.width && y >= box.y && y < box.y + box.height;

const luminance = (rgb: number[]) =>
  rgb.map((c) => c / 255).map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)).reduce((sum, c, i) => sum + c * [0.2126, 0.7152, 0.0722][i]!, 0);

describe('link preview picture (WEB-12, decision 277)', () => {
  it('is a PNG of 1200 x 630', async () => {
    const { format, width, height } = await sharp(await ogPicture(sample)).metadata();
    expect({ format, width, height }).toEqual({ format: 'png', width: 1200, height: 630 });
  });

  it('is the same for the same subtitle and another one when either language changes', async () => {
    const [first, again, otherId, otherEn] = await Promise.all(
      [sample, sample, { ...sample, id: 'Subjudul lain' }, { ...sample, en: 'Another subtitle' }].map(ogPicture),
    );
    expect(first!.equals(again!)).toBe(true);
    expect(first!.equals(otherId!)).toBe(false);
    expect(first!.equals(otherEn!)).toBe(false);
  });

  it.each([
    ['the released one', texts['hero.lede']],
    ['a usual one', sample],
    ['the longest', { id: fill(sample.id), en: fill(sample.en) }],
    ['the longest without a space', { id: 'W'.repeat(LONGEST), en: 'm\u00a0'.repeat(LONGEST / 2) }],
  ])('keeps the subtitle in its columns: %s', async (_, subtitle) => {
    const [with_, without] = await Promise.all([pixels(await ogPicture(subtitle)), pixels(await ogPicture(blank))]);
    const drawn = { id: 0, en: 0, outside: 0 };
    for (let i = 0; i < with_.length; i += 3) {
      if (with_[i] === without[i] && with_[i + 1] === without[i + 1] && with_[i + 2] === without[i + 2]) continue;
      const x = (i / 3) % WIDTH;
      const y = Math.floor(i / 3 / WIDTH);
      drawn[inside(id, x, y) ? 'id' : inside(en, x, y) ? 'en' : 'outside']++;
    }
    expect(drawn.outside).toBe(0);
    expect(Math.min(drawn.id, drawn.en)).toBeGreaterThan(0);
  });

  it('has AA contrast behind every letter', async () => {
    const ground = await pixels(await ogPicture(blank));
    const text = luminance([0xf2, 0xf4, 0xf3]);
    let worst = Infinity;
    for (let y = id.y; y < HEIGHT - BAR; y++) {
      for (let x = id.x; x < en.x + en.width; x++) {
        const i = (y * WIDTH + x) * 3;
        worst = Math.min(worst, (text + 0.05) / (luminance([...ground.subarray(i, i + 3)]) + 0.05));
      }
    }
    expect(worst).toBeGreaterThanOrEqual(4.5);
  });
});

describe('wrap', () => {
  it('loses no text and breaks at spaces only', () => {
    for (const text of [sample.id, sample.en, fill(sample.en)]) expect(wrap(text, 28, 520).join(' ')).toBe(text);
  });

  it('never breaks at a no-break space', () => {
    const lines = wrap('Stasiun Bundaran\u00a0HI '.repeat(9), 28, 520);
    expect(lines.length).toBeGreaterThan(2);
    for (const line of lines) expect(line).not.toMatch(/Bundaran$|^HI/);
  });

  it('breaks a word that is longer than a line', () => {
    const lines = wrap(`a ${'W'.repeat(100)} b`, 28, 520);
    expect(lines.length).toBeGreaterThan(3);
    expect(lines.join('')).toBe(`a${'W'.repeat(100)} b`);
  });
});
