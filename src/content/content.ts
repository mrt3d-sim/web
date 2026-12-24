import bundle from './bundle.json' with { type: 'json' };
import own from './pages.json' with { type: 'json' };
import type { components } from './schema';

type Schemas = components['schemas'];
type Bundle = Schemas['Bundle'];
export type LinkTarget = Schemas['LinkTarget'];
export type TextBlock = Schemas['TextBlock'];
export type TextSpan = Schemas['TextSpan'];

/** Content of the last release of `cms` (ADR 0011); `pnpm check` compares the file with the contract type. */
export const { texts, facts }: Pick<Bundle, 'texts' | 'facts'> = bundle;
/** A JSON import widens the app names and chapter ids to `string`; test/content.test.ts checks them. */
export const { navbar, story_order, app_links, footer } = bundle as Bundle;

/** The texts of the other pages: those of the release, or ours for a page that nobody has changed in the admin (CMS-17). */
export const pages: Required<Schemas['Pages']> = { ...(own as Required<Schemas['Pages']>), ...(bundle as Bundle).pages };

/** The pieces of a line, those of one link together. */
export const inLinks = (line: TextSpan[]) =>
  line.reduce<{ href: string | undefined; spans: TextSpan[] }[]>((runs, span) => {
    const last = runs.at(-1);
    if (last?.href === span.href && last) last.spans.push(span);
    else runs.push({ href: span.href, spans: [span] });
    return runs;
  }, []);
