# web

The landing page of MRT3D Sim: a static site that explains the simulated Bundaran HI station and links to its apps.

> **Concept/demo — not an official MRT Jakarta product. All operational data is simulated.**

![MRT3D Sim — simulated Bundaran HI station, 3D view](https://raw.githubusercontent.com/mrt3d-sim/viewer/main/docs/media/demo-light.gif)

*Simulation recording: a train arrives, an escalator goes out of service, and the dashboard alert leads to it in 3D.*

## What it is

MRT3D Sim simulates one underground MRT station, Bundaran HI in Jakarta: trains, waiting passengers and faults
such as an escalator out of service. A server runs the simulation; a 3D viewer and an operations dashboard show
the same state live. This repo is the front door: a single page, in Bahasa Indonesia with an English toggle,
that says what the project is, how the parts fit together and where the station facts come from, and links to
the viewer, the dashboard, the API docs and the content admin. It is a static build with no server and no runtime API call. All
repos: [github.com/mrt3d-sim](https://github.com/mrt3d-sim).

| Light | Dark |
|---|---|
| ![Landing page, light theme, Indonesian: the hero with the 3D recording and the track-occupancy graph](docs/media/hero-light.webp) | ![Landing page, dark theme, English: the hero with the 3D recording and the track-occupancy graph](docs/media/hero-dark.webp) |
| ![The "What the system does" section, light theme, Indonesian, with the train-graph lines in the background](docs/media/story-light.webp) | ![The "What the system does" section, dark theme, English, with the train-graph lines in the background](docs/media/story-dark.webp) |

## Run it

Standalone, from a fresh clone (pnpm, Node 24 or newer; `.nvmrc` pins 26; no backend needed):

```bash
pnpm install
cp .env.example .env     # link targets for the apps; the defaults are the local ports
pnpm build
pnpm preview             # http://localhost:4321; if it runs in the background, stop it with: pnpm exec astro preview stop
```

Full stack (simulator, API, `auth`, `cms`, viewer, dashboard, API docs and this page): `make up` in the private companion repo
`platform` (members only).

## How it fits

The page makes no REST or WebSocket call, neither at build time nor at runtime: texts, station facts and link targets
are baked in. The texts, facts, navigation, app cards, footer and story order come from `src/content/bundle.json`,
which the content service [`cms`](https://github.com/mrt3d-sim/cms) commits here on every publish; do not edit it by
hand, the next publish replaces it. Interface texts, the disclaimer, the architecture diagram and the recording graph
stay in `src/i18n/`. The build draws the link preview `og.png` from the same bundle: the hero subtitle in both
languages over a still of the 3D view. `src/content/schema.d.ts` is the type of the bundle, generated from the
contract in `platform`. Link targets come from `PUBLIC_DASHBOARD_URL`, `PUBLIC_VIEWER_URL`, `PUBLIC_API_DOCS_URL` and
`PUBLIC_CMS_URL` (see `.env.example`); `pnpm dev` falls back to the local ports, `pnpm build` fails unless all four
are set. While one of them is on this machine (`localhost`, `127.0.0.1`, `[::1]`), the page also says that the apps
must be started first; with hosted addresses those texts are not in the page. `PUBLIC_WEB_URL` is the address of this
site (default `http://localhost:4321`); the canonical link, `og:url` and `og:image` follow it. Every station fact
carries a public source link.

What the texts may not say (claims of being official or live, parts of another station's text, and so on) stands in
`test/content-rules.json`, a copy of the contract in `platform`. `cms` follows the same file, so its admin refuses what
`pnpm test` refuses here. After a change of the contract: `cp ../platform/contracts/cms/content-rules.json test/`.
The file also lists the station facts that decisions 87 to 89 of the project pin. Such a fact changes only with a new
decision and a change of `test/station-facts.test.ts` in the same step; otherwise the CI goes red after the publish.

## Commands

```bash
pnpm dev                 # http://localhost:4321
pnpm lint && pnpm check && pnpm test
pnpm build               # static output in dist/
pnpm test:dist           # guard the build: no fetch/WebSocket/backend, assets served locally; local and hosted mode
pnpm e2e                 # Playwright; previews dist/ on :4331 (PW_MOCK_PORT=<port> to change it)
pnpm sync:upstream       # copy design tokens and logos from the sibling repos
pnpm sync:upstream:check # fail when a copy differs from its source (runs in CI)
pnpm gen:types           # generate the bundle type from ../platform/contracts/cms (CI fails on drift)
pnpm content:pull        # fetch the latest release from CMS_URL by hand; --preview fetches the drafts, never commit those
```

## Design

Astro, TypeScript strict, little client JS (menus, splash, theme, hero video, one scroll reveal).
`src/styles/tokens.css` is a synced copy of the shared design tokens; never edit it here. The font is Archivo,
self-hosted. Theme (light / dark / system) and language are stored in `localStorage` and applied by an inline head
script before the first paint. Light and dark pictures and clips load only for the active theme.

## Licence

Code: MIT ([LICENSE](LICENSE)). Docs and generated media: CC BY 4.0 ([LICENSE-docs](LICENSE-docs)). Third-party
parts keep their own licence: the Archivo font (SIL Open Font License 1.1) and npm dependencies under theirs.
