# web

Static Astro landing page for the MRT Jakarta 3D station simulation (Bundaran HI first). It explains
what the project is, why it exists and how it works, shows the architecture overview and Bundaran HI
station facts with public source links, and links to the dashboard, the 3D viewer and the API docs.
Bahasa Indonesia first with a language menu, light / dark / system theme, Lottie splash on first load.

> Concept/demo — not an official MRT Jakarta product; data simulated.

## How it fits

`web` is the entry page of the platform. It consumes no API and makes no runtime REST or WebSocket
call: station facts and link targets are baked in at build time. Link targets come from
`PUBLIC_DASHBOARD_URL`, `PUBLIC_VIEWER_URL` and `PUBLIC_API_DOCS_URL` (see `.env.example`).
`pnpm dev` falls back to the local ports; `pnpm build` fails unless all three are set.

## Requirements owned

WEB-01 (what/why/how, ID + EN), WEB-02 (disclaimer without scrolling), WEB-03 (links),
WEB-04 (architecture overview), WEB-05 (Lottie splash), WEB-06 (station facts with sources),
WEB-07 (static build, no server runtime). WEB-08 and WEB-09 come in Phase 2 and 3.

## Commands

```bash
pnpm install
pnpm dev                 # http://localhost:4321
pnpm lint && pnpm check && pnpm test
pnpm build               # static output in dist/
pnpm test:dist           # build + guard: no fetch/WebSocket/backend, assets served locally
pnpm preview             # serve dist/ on :4321
pnpm e2e                 # Playwright; previews dist/ on :4331 (PW_MOCK_PORT=<port> to change it)
pnpm sync:upstream       # copy tokens.css from ../platform, logos and splash from ../assets
pnpm sync:upstream:check # fail when a copy differs from its source (sha256; runs in CI)
```

## Standalone mode (NFR-17)

The build in `dist/` needs no backend. Run `pnpm build && pnpm preview`, or serve `dist/` with any
static server. In Docker: `docker compose --profile web up -d --build web` from `../platform`, the
private companion repo `platform` (members only); busybox httpd on 127.0.0.1:4321, health at
`/healthz`.

## Design

Direction B "Grafik" ([DESIGN](../platform/docs/DESIGN.md)). `src/styles/tokens.css` is a verbatim copy of
`../platform/design/tokens.css`; never edit it here. The font is Archivo, self-hosted from
`@fontsource-variable/archivo`. Theme and language are stored in `localStorage` (`theme`, `lang`) and applied
by an inline head script before the first paint.

## Links

- Repo rules and requirements: [CLAUDE.md](CLAUDE.md)
- Setup from zero: [SETUP.md](SETUP.md)
- Platform docs (private companion repo `platform`, members only; sibling clone): [PRD](../platform/docs/PRD.md), [ARCHITECTURE](../platform/docs/ARCHITECTURE.md), [DESIGN](../platform/docs/DESIGN.md)

## Licence

Public repo; no deploy, no hosting. Code: MIT ([LICENSE](LICENSE)). Docs, Markdown and generated
assets: CC BY 4.0 ([LICENSE-docs](LICENSE-docs)). Third-party sources keep their own licence. Concept/demo — not an
official MRT Jakarta product; data simulated.

## Status

Phase 1 done. UI redesign step 4.1 done (tokens, header, theme and language menus, corrected station facts);
step 4.2 (hero imagery, diagram spacing, favicon and social image) is next.
