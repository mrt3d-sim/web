import { texts } from '../content/content';
import { ogPicture } from '../og/picture';

export const GET = async () => new Response(new Uint8Array(await ogPicture(texts['hero.lede'])), { headers: { 'Content-Type': 'image/png' } });
