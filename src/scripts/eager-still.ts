import { createHash } from 'node:crypto';

/** Runs right after the stills of the hero: the one of the active theme need not wait for the layout, the other stays unfetched. */
export const EAGER_STILL = "for (const i of document.querySelectorAll('.media .still')) if (i.getClientRects().length) i.loading = 'eager';";
/** For the content policy: Astro does not hash an inline script itself. */
export const EAGER_STILL_HASH = `sha256-${createHash('sha256').update(EAGER_STILL).digest('base64')}` as const;
