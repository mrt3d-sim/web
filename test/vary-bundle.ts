// A content-only change of the bundle, of the kind a cms release makes. CI runs every test again on the page built from
// it, so no test can pin what a release may change. Rewrites src/content/bundle.json: `git checkout` it afterwards.
import { readFileSync, writeFileSync } from 'node:fs';
import type { components } from '../src/content/schema';
import rules from './content-rules.json' with { type: 'json' };

type Bundle = components['schemas']['Bundle'];

const FILE = new URL('../src/content/bundle.json', import.meta.url);
const bundle = JSON.parse(readFileSync(FILE, 'utf8')) as Bundle;
const link = (key: string, id: string, en: string, href: string, visible = true) => ({ key, label: { id, en }, target: { href }, visible });

bundle.texts['hero.title'] = { id: 'Stasiun uji', en: 'Test station' };
bundle.texts['meta.title'] = { id: 'Judul uji', en: 'Test title' };
if (bundle.navbar.filter((l) => l.visible).length > 1) bundle.navbar.splice(bundle.navbar.findIndex((l) => l.visible), 1);
bundle.story_order.reverse();
bundle.app_links.reverse();

const { footer } = bundle;
footer.note = { id: 'Catatan uji.', en: 'A test note.' };
footer.groups.find((g) => g.visible)?.links.push(link('extra', 'Cara kerja', 'How it works', '/#how'), link('extra-hidden', 'Tersembunyi', 'Hidden', '/#why', false));
footer.groups.push({ key: 'extra', title: { id: 'Lainnya', en: 'More' }, links: [link('extra-why', 'Mengapa', 'Why', '/#why')], visible: true });
const [profile] = Object.keys(footer.profiles ?? {}) as (keyof NonNullable<typeof footer.profiles>)[];
if (profile) delete footer.profiles![profile];

const pinned = new Set(rules.pinned_facts.facts.map((f) => f.key));
for (const station of bundle.facts) station.groups.find((g) => g.facts.length > 1 && !pinned.has(g.facts.at(-1)!.key))?.facts.pop();

writeFileSync(FILE, `${JSON.stringify(bundle, null, 2)}\n`);
