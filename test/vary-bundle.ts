// A content-only change of the bundle, of the kind a cms release makes. CI runs every test again on the page built from
// it, so no test can pin what a release may change. Rewrites src/content/bundle.json: `git checkout` it afterwards.
import { readFileSync, writeFileSync } from 'node:fs';
import own from '../src/content/pages.json' with { type: 'json' };
import type { components } from '../src/content/schema';
import rules from './content-rules.json' with { type: 'json' };

type Bundle = components['schemas']['Bundle'];
type AboutPage = components['schemas']['AboutPage'];
type AccessibilityPage = components['schemas']['AccessibilityPage'];
type TextBlock = components['schemas']['TextBlock'];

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

/** All that the editor of the admin makes, as people write: lines that wrap, days of any length, a small heading first. `other` is a label of the other language, and the English `licence` is a part of the Indonesian one. */
const everything = (word: string, long: string, href: string, other: string, licence: string): TextBlock[] => [
  { type: 'heading', level: 2, text: [{ text: `${word} kecil` }] },
  { type: 'quote', text: [{ text: `${word}: “` }, { text: 'MRT', italic: true }, { text: `”. ${long}` }] },
  { type: 'heading', level: 1, text: [{ text: word, bold: true }, { text: ' 1' }] },
  { type: 'heading', level: 2, text: [{ text: `${word} 2` }] },
  { type: 'paragraph', text: [{ text: `${word} < 5 & ` }, { text: 'GitHub', href: 'https://github.com/mrt3d-sim', bold: true }, { text: `. ${long}` }] },
  { type: 'paragraph', text: [{ text: `${word} ` }, { text: other, href }, { text: ', ' }, { text: other, bold: true }, { text: '.' }] },
  { type: 'paragraph', text: [{ text: licence }] },
  {
    type: 'list',
    ordered: true,
    items: [[{ text: word, href, bold: true, italic: true }, { text: ' 3', href }, { text: ' ' }, { text: '4', href: '/#facts' }, { text: `, ${word}.` }], [{ text: `${word} 5. ${long}` }]],
  },
  {
    type: 'list',
    ordered: false,
    items: [[{ text: '24 September 2026', bold: true }, { text: ` ${word} 6. ${long}` }], [{ text: '1 Jan 2027', bold: true }, { text: ` ${word} 7.` }], [{ text: `${word} 8, localhost:4321.` }]],
  },
];
const body = {
  id: everything(
    'Kata uji',
    'Kalimat uji ini cukup panjang untuk mengisi lebih dari satu baris, juga di layar yang lebar, supaya panjang barisnya ikut diuji.',
    '/masukan/',
    'How it works',
    'Lisensi data peta: Open Database License (ODbL) 1.0.',
  ),
  // The languages may differ in their blocks.
  en: everything(
    'Test word',
    'This sentence is long enough to fill more than one line, on a wide screen too, so that the length of its lines is tested as well.',
    'https://jakartamrt.co.id/api/v1',
    'Cara kerja',
    'Open Database License (ODbL) 1.0',
  ).reverse(),
};
const varied = <Page extends AboutPage | AccessibilityPage>(page: Page, key: string): Page => ({
  ...page,
  title: { id: `Pertanggungjawaban ${key}`, en: `Test responsibilities ${key}` },
  meta_title: { id: `Judul halaman uji ${key}`, en: `Title of the test page ${key}` },
  intro: body,
  sections: Object.fromEntries(Object.keys(page.sections).map((id) => [id, { title: { id: `Mempertanggungjawabkan ${id}`, en: `Responsibilities ${id}` }, body }])),
});
bundle.pages = { about: varied(own.about as AboutPage, 'a'), accessibility: varied(own.accessibility as AccessibilityPage, 'b') };

const pinned = new Set(rules.pinned_facts.facts.map((f) => f.key));
for (const station of bundle.facts) station.groups.find((g) => g.facts.length > 1 && !pinned.has(g.facts.at(-1)!.key))?.facts.pop();

writeFileSync(FILE, `${JSON.stringify(bundle, null, 2)}\n`);
