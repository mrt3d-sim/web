# web

The landing page of MRT3D Sim: a static site that explains the simulated Bundaran HI station and links to its apps.

> **Concept/demo — not an official MRT Jakarta product. All operational data is simulated.**

Live: **https://mrt3d.didapatria.com** (Indonesian) and **https://mrt3d.didapatria.com/en/** (English). 3D view:
https://3d.mrt3d.didapatria.com. Dashboard: https://dash.mrt3d.didapatria.com.

![MRT3D Sim — simulated Bundaran HI station, 3D view; the train's arrival is sped up 3x](https://raw.githubusercontent.com/mrt3d-sim/viewer/main/docs/media/demo-light.gif)

*Simulation recording: a train arrives (sped up 3x), an escalator goes out of service, and the dashboard alert leads to it in 3D (real time, with cuts).*

## What it is

MRT3D Sim simulates one underground MRT station, Bundaran HI in Jakarta: trains, waiting passengers and faults
such as an escalator out of service. A server runs the simulation. A 3D viewer and an operations dashboard show
the same state live.

This repo is the front door: one page, in Bahasa Indonesia at `/` and in English at `/en/`. It says what the project is, how
the parts fit together and where the station facts come from. It links to the viewer, the dashboard, the API docs and
the content admin. The page is static: it has no server, calls no API and shows at once, without a splash screen. Beside it are a few smaller
pages. Two are linked in the footer. Feedback (`/masukan/`, `/en/feedback/`) is linked in a band above the footer of every other page, and is the
only one that calls a service.

All repos: [github.com/mrt3d-sim](https://github.com/mrt3d-sim).

| Light | Dark |
|---|---|
| ![Landing page, light theme, Indonesian: the hero with a train arriving in the 3D recording and the track-occupancy graph](docs/media/hero-light.webp) | ![Landing page, dark theme, English: the hero with a train arriving in the 3D recording and the track-occupancy graph](docs/media/hero-dark.webp) |
| ![The band "Built with" and the "What the system does" section, light theme, Indonesian, with the section links and the picture of the 3D view](docs/media/story-light.webp) | ![The band "Built with" and the "What the system does" section, dark theme, English, with the section links and the picture of the 3D view](docs/media/story-dark.webp) |

## Run it

Standalone, from a fresh clone (pnpm, Node 24 or newer; `.nvmrc` pins 26; no backend needed):

```bash
pnpm install
cp .env.example .env     # link targets for the apps; the defaults are the local ports
pnpm build
pnpm preview             # http://localhost:4321; if it runs in the background, stop it with: pnpm exec astro preview stop
```

Full stack (simulator, API, `auth`, `cms`, viewer, dashboard, API docs and this page): `make up` in the private
companion repo `platform` (members only).

## How it fits

The build puts everything into the page: texts, station facts and links. The landing page makes no REST or WebSocket call,
and neither does the build.

**Feedback** goes from the browser to [`cms`](https://github.com/mrt3d-sim/cms), without an account and without a name if
somebody likes. The sender gets a code that shows what became of it. The page also lists what `cms` has published, and always
leads to [GitHub Discussions](https://github.com/mrt3d-sim/.github/discussions), also while the form is closed.

**Texts and facts** come from `src/content/bundle.json`: the texts, station facts, navigation, app cards, footer and
story order. The content service [`cms`](https://github.com/mrt3d-sim/cms) commits this file here on every publish. Do
not edit it by hand: the next publish replaces it. Its type, `src/content/schema.d.ts`, is generated from the contract in
`platform`. Every station fact has a link to its public source. The formatted texts of `/tentang/` and `/aksesibilitas/` come
with the bundle too once somebody has changed them in `cms`; until then the site shows its own, `src/content/pages.json`.

**Other texts** stay in `src/i18n/`: the interface texts, the disclaimer, the architecture diagram and the recording
graph.

**Links to the apps** come from `PUBLIC_DASHBOARD_URL`, `PUBLIC_VIEWER_URL`, `PUBLIC_API_DOCS_URL` and `PUBLIC_CMS_URL`
(see `.env.example`). `pnpm dev` falls back to the local ports; `pnpm build` fails unless all four are set. If one of
them points to this machine (`localhost`, `127.0.0.1`, `[::1]`), the page also says that you must start the apps first.

**Two languages, two addresses.** `/` is Indonesian and `/en/` English; each is complete without JavaScript and holds only its
own language. The smaller pages follow the same rules: each has one address per language, in `src/i18n/addresses.ts`. The address decides, and the language of the browser counts for nothing. There are two exceptions. `?lang=id|en`,
which the other apps put in their links to this page, leads to the page of that language. And for a visitor who chose English
in any app, `/` leads to `/en/` when it is opened from outside the site; a link inside the site and Back still show `/`.
`/en/` stays, whatever was chosen before. The language menu consists of links that keep the section. An unknown address
answers with one page in both languages.

**The address of the site** is `PUBLIC_WEB_URL` (default `http://localhost:4321`). The canonical link, the links between the
languages (`hreflang`), `og:url`, `og:image`, `/sitemap.xml` and `/robots.txt` follow it. The sitemap lists every page, and
`robots.txt` allows everything and names the sitemap. The build draws the link preview `og.png` from the bundle: the hero subtitle in both languages over
a picture of the 3D view.

**The footer** has the link groups of the bundle and, in a row of their own, the profiles in two groups: Proyek / Project (the GitHub
organisation) and Pembuat / Author (GitHub, LinkedIn, Threads, Instagram). A profile that is not set is left out. The pages
about accessibility and about the project stand at the end of that row.

**Hosting.** CI publishes the image `ghcr.io/mrt3d-sim/web` from green `main`. It takes its domain from `BASE_DOMAIN` when the
container starts; see "Hosting" in [SETUP.md](SETUP.md).

**What the texts may not say** is in `test/content-rules.json`, for example a claim that the site is official or live. It
is a copy of the contract in `platform`. `cms` follows the same file, so its admin refuses what `pnpm test` refuses here.
After a change of the contract: `cp ../platform/contracts/cms/content-rules.json test/`.

**A few station facts are pinned** in the same file and in `test/station-facts.test.ts`, so a publish cannot change them
by accident. To change one, change the contract and the test first; otherwise CI fails after the publish.

## Commands

```bash
pnpm dev                 # http://localhost:4321
pnpm lint && pnpm check && pnpm test
pnpm build               # static output in dist/
pnpm test:dist           # guard the build: no fetch/WebSocket/backend outside the feedback page, assets served locally; local and hosted mode
pnpm e2e                 # Playwright; previews dist/ on :4331 (PW_MOCK_PORT=<port> to change it)
pnpm sync:upstream       # copy design tokens, the accessibility panel and logos from the sibling repos
pnpm sync:upstream:check # fail when a copy differs from its source (runs in CI)
pnpm gen:types           # generate the bundle type from ../platform/contracts/cms (CI fails on drift)
pnpm content:pull        # fetch the latest release from CMS_URL by hand; --preview fetches the drafts, never commit those
```

CI: a push to `main` takes about 4 minutes (December 2026); one that changes only documents skips the browser tests, the image and
its publishing.

## Design

The site uses Astro with strict TypeScript. It has little client JavaScript: menus, theme, hero video, a clock, one
scroll reveal and the button back to the top, which hides where it would cover a link of the footer or what has the focus. `src/styles/tokens.css` is a synced copy of the shared design tokens; never edit it here. Both
fonts are self-hosted: Archivo for words, Sometype Mono for figures. A choice of theme (light / dark / system) or language
goes into the cookie `mrt3d_prefs`, which all apps of the domain read and write, so it holds in each of them. Without a cookie
the theme comes from a copy in `localStorage`. A small script in the head applies it before the first paint. Pictures and
clips load only for the active theme.

The accessibility panel in the header reads the page aloud with a voice of the browser. It also offers larger text, wider spacing
("Mudah dibaca" / "Easier to read"), high contrast, less motion, underlined links, a strong focus ring and the 3D view as text. Its
choices stand in the same cookie, and it follows what the device already asks for. All five apps have the same panel:
`src/scripts/a11y.js` and `src/styles/a11y.css` are synced copies too.
`/aksesibilitas/` and `/en/accessibility/` say what works and what is still missing.

`/tentang/` and `/en/about/` say who built this and how, with sources, licences, known faults of the model and a list of changes.

The look is direction B "Grafik" of the shared design: a white (or graphite) page without boxes, one grid with the title
on the left and its content beside it, and a tinted ground only under the track-occupancy graph and the band that asks for feedback. On a desktop the title,
the clip and the whole graph are the first screen.

## Licence

Code: MIT ([LICENSE](LICENSE)). Docs and generated media: CC BY 4.0 ([LICENSE-docs](LICENSE-docs)). Third-party
parts keep their own licence: the fonts Archivo and Sometype Mono (SIL Open Font License 1.1), the icons of the footer (GitHub, Threads and
Instagram from Simple Icons, CC0 1.0; LinkedIn from Bootstrap Icons, MIT, © The Bootstrap Authors), all other icons ([Lucide](https://lucide.dev), ISC, © Lucide Icons and
Contributors, some of them from Feather, MIT, © Cole Bemis) and npm dependencies under theirs. The logos of the band "Built with" are from Simple Icons too,
unaltered and in one colour, and some of them have a licence of their own. [stack-logos.md](src/data/stack-logos.md) has the source, licence and brand rule of each,
and says which ones do not follow that rule but are shown by decision of the owner of this project. All these names and logos belong to their owners, who are not
partners of this project and do not endorse it.
The streets on the four pictures of Entrance A are ©
[OpenStreetMap contributors](https://www.openstreetmap.org/copyright) (ODbL 1.0).
