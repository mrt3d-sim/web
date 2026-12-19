import bundle from './bundle.json' with { type: 'json' };
import type { components } from './schema';

type Bundle = components['schemas']['Bundle'];

/** Texts and station facts of the last release of `cms` (ADR 0011); `pnpm check` compares the file with the contract type. */
export const { texts, facts }: Pick<Bundle, 'texts' | 'facts'> = bundle;
