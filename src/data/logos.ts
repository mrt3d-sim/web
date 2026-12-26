import sharp from 'sharp';

/**
 * The logos of the band "Built with", by the key of each thing in stack.ts: `go.svg` for both grounds, `rust-light.svg` and
 * `rust-dark.svg` for the light and the dark page. A new file is enough to show a logo; where it is from and which rule allows it
 * goes into stack-logos.md. The files are as their brand gives them.
 */
const FILES = import.meta.glob<string>('../assets/stack/*', { query: '?url&no-inline', import: 'default', eager: true });

export interface Logo {
  src: string;
  /** The page it is for; none is for both. */
  ground: 'light' | 'dark' | undefined;
  /** Width by height of what is drawn, without the empty edge, which some brands leave wide and others not at all. */
  ratio: number;
  /** Where the file lies on that part, in per cent of it. */
  place: { left: number; top: number; width: number; height: number };
}

async function measure(file: string): Promise<Pick<Logo, 'ratio' | 'place'>> {
  // sharp reads no .ico; those of Three.js are square and have no edge.
  if (file.endsWith('.ico')) return { ratio: 1, place: { left: 0, top: 0, width: 100, height: 100 } };
  const { data, info } = await sharp(file, { density: 300 }).png().toBuffer({ resolveWithObject: true });
  const { info: drawn } = await sharp(data).trim({ background: 'transparent' }).toBuffer({ resolveWithObject: true });
  const percent = (part: number, whole: number) => Math.round((part / whole) * 1000) / 10;
  return {
    ratio: Math.round((drawn.width / drawn.height) * 1000) / 1000,
    place: {
      left: percent(drawn.trimOffsetLeft!, drawn.width),
      top: percent(drawn.trimOffsetTop!, drawn.height),
      width: percent(info.width, drawn.width),
      height: percent(info.height, drawn.height),
    },
  };
}

export const LOGOS: Record<string, Logo[]> = {};
for (const [path, src] of Object.entries(FILES)) {
  const [, name, key, ground] = /\/((\w+?)(?:-(light|dark))?\.\w+)$/.exec(path)!;
  // From the package root, as in og/picture.ts.
  (LOGOS[key!] ??= []).push({ src, ground: ground as Logo['ground'], ...(await measure(`src/assets/stack/${name}`)) });
}
