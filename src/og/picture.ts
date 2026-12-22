import { readFileSync } from 'node:fs';
import { create, type Font } from 'fontkitten';
import sharp from 'sharp';
import { t } from '../i18n/catalog';
import { LANGS, type Lang } from '../i18n/lang';

export const WIDTH = 1200;
export const HEIGHT = 630;
/** Where the subtitle may be: Indonesian in the left column, English in the right one. */
export const COLUMNS: Record<Lang, { x: number; y: number; width: number; height: number }> = {
  id: { x: 56, y: 296, width: 520, height: 248 },
  en: { x: 624, y: 296, width: 520, height: 248 },
};
export const BAR = 66;

// Paths are relative to the package root, where pnpm runs its scripts; the build moves this module.
// The default weight of the variable font is 600.
const FONTS = ['latin', 'latin-ext'].map((subset) => {
  const file = `node_modules/@fontsource-variable/archivo/files/archivo-${subset}-wght-normal.woff2`;
  return create(readFileSync(file)) as Font;
});
const tokens = readFileSync('src/styles/tokens.css', 'utf8');
const token = (name: string) => new RegExp(`--${name}: (#[0-9A-F]{6});`).exec(tokens)![1]!;

const EM = FONTS[0]!.unitsPerEm;
const LEADING = 1.32;
const LARGEST = 28;

// Outlines, not text: the machine that builds has no fonts. A character Archivo lacks is drawn as the box of the font.
function glyphs(text: string) {
  return [...text.normalize()].map((char) => {
    const code = /\s/.test(char) ? 0x20 : char.codePointAt(0)!;
    return (FONTS.find((font) => font.hasGlyphForCodePoint(code)) ?? FONTS[0]!).glyphForCodePoint(code);
  });
}

const measure = (text: string, size: number) => glyphs(text).reduce((sum, g) => sum + g.advanceWidth, 0) * (size / EM);

/** Breaks at spaces, never at a no-break space; a word longer than a line breaks anywhere. */
export function wrap(text: string, size: number, width: number): string[] {
  const lines = [''];
  for (const word of text.trim().split(/ +/)) {
    const joined = lines.at(-1) ? `${lines.at(-1)} ${word}` : word;
    if (measure(joined, size) <= width) {
      lines[lines.length - 1] = joined;
      continue;
    }
    if (lines.at(-1)) lines.push('');
    for (const char of word) {
      if (measure(lines.at(-1)! + char, size) > width) lines.push('');
      lines[lines.length - 1] += char;
    }
  }
  return lines;
}

/** The largest size at which the text fits its column. */
function fit(text: string, { width, height }: (typeof COLUMNS)[Lang]): number {
  let size = LARGEST;
  while (wrap(text, size, width).length * size * LEADING > height) size--;
  return size;
}

function line(text: string, x: number, baseline: number, size: number): string {
  const scale = size / EM;
  let pen = x;
  return glyphs(text)
    .map((glyph) => {
      const path = `<path transform="translate(${pen} ${baseline}) scale(${scale} ${-scale})" d="${glyph.path.toSVG()}"/>`;
      pen += glyph.advanceWidth * scale;
      return path;
    })
    .join('');
}

/** The link preview (decision 277): project mark with its name, subtitle in both languages and the disclaimer over the hero still. */
export async function ogPicture(subtitle: Record<Lang, string>): Promise<Buffer> {
  // Light letters on graphite over the picture, whatever the disclaimer bar of the page looks like.
  const ground = token('text');
  const size = Math.min(...LANGS.map((lang) => fit(subtitle[lang], COLUMNS[lang])));
  const column = (lang: Lang) => {
    const { x, y, width } = COLUMNS[lang];
    return wrap(subtitle[lang], size, width).map((text, i) => line(text, x, y + (i + 0.95) * size * LEADING, size)).join('');
  };
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${WIDTH}" height="${HEIGHT}">
    <linearGradient id="scrim" x2="0" y2="1">
      <stop offset="0.22" stop-color="${ground}" stop-opacity="0"/>
      <stop offset="0.46" stop-color="${ground}" stop-opacity="0.84"/>
      <stop offset="1" stop-color="${ground}" stop-opacity="0.94"/>
    </linearGradient>
    <rect width="100%" height="100%" fill="url(#scrim)"/>
    <rect y="${HEIGHT - BAR}" width="100%" height="${BAR}" fill="${ground}"/>
    <g fill="${token('plot')}">
      ${column('id')}${column('en')}
      ${line(t('id', 'disclaimer.id'), COLUMNS.id.x, HEIGHT - BAR / 2 + 6, 16)}
      ${line(t('en', 'disclaimer.en'), COLUMNS.en.x, HEIGHT - BAR / 2 + 6, 16)}
    </g>
  </svg>`;
  const still = sharp('src/assets/capture/og.png').extract({ left: 260, top: 130, width: 1400, height: 735 }).resize(WIDTH, HEIGHT);
  const logo = await sharp('src/assets/brand/logo-dark.png').resize({ height: 72 }).toBuffer();
  return still
    .composite([{ input: Buffer.from(svg) }, { input: logo, left: COLUMNS.id.x, top: 44 }])
    .png()
    .toBuffer();
}
