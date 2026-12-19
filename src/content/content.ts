import bundle from './bundle.json' with { type: 'json' };
import type { components } from './schema';

type Bundle = components['schemas']['Bundle'];
export type LinkTarget = components['schemas']['LinkTarget'];

/** Content of the last release of `cms` (ADR 0011); `pnpm check` compares the file with the contract type. */
export const { texts, facts }: Pick<Bundle, 'texts' | 'facts'> = bundle;
/** A JSON import widens the app names and chapter ids to `string`; test/content.test.ts checks them. */
export const { navbar, story_order, app_links, footer } = bundle as Bundle;
