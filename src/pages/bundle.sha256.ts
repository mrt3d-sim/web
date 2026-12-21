import { createHash } from 'node:crypto';
import bundle from '../content/bundle.json?raw';

/** ADR 0016: which release the site shows; cms compares it with the sha256 of its releases. */
export const GET = () => new Response(createHash('sha256').update(bundle).digest('hex'));
