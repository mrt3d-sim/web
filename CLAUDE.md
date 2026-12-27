# web — CLAUDE.md

## Purpose

Landing page for a 3D simulation of an MRT Jakarta station: what, why, how; architecture overview;
Bundaran HI station facts with public sources; links to dashboard, viewer, API docs and CMS. Static
build, no server runtime, no REST call from the page (facts baked in at build time); only the feedback page
calls a service, `cms` (decision 630). With `CMS_URL` the container
builds the site again when cms has a new release (`start.sh`, ADR 0016).

Disclaimer on every page, without scrolling: "Concept/demo — not an official MRT Jakarta product; data simulated."
(Indonesian: "Konsep/demo — bukan produk resmi MRT Jakarta; data disimulasikan.")

## Stack

- **Astro** (static output) — the one main framework. TypeScript strict. Named exports.
- Pages: the table `PAGES` in `src/i18n/addresses.ts` has the address of each page per language; the language menu, `data-other`, canonical, `hreflang`, the links at the end of the footer and the sitemap follow it. A page of the table counts as soon as its file `src/pages/[...<key>].astro` is there, and needs an icon in `Footer.astro`; it gives `Base` its own `title` and `description` (`<key>.meta.*` in the catalogs, or `pages.<key>` of the content).
- i18n: `/` is Bahasa Indonesia, `/en/` English, both from `src/pages/[...lang]/index.astro`; a component reads its language from `Astro.currentLocale`, a page holds only its own (WEB-13). The language menu is links; `?lang=` redirects, and an Indonesian page redirects to its English one when the cookie says English and it is opened from outside the site (decision 581); a page below `/en/` never redirects because of the cookie. `404.astro` speaks both languages and never redirects, because the server has one page for all unknown addresses. Content from the cms bundle, interface texts from message catalogs (ADR 0009).
- Theme menu: light / dark / system. Theme and language stand in one cookie for all apps, `mrt3d_prefs` (decision 580; format and order in [DESIGN](../platform/docs/DESIGN.md) "Theme"); only `sharePref` in the head script of `src/layouts/Base.astro` writes it.
- Accessibility panel (WEB-15): names, order, words and "Bacakan" are in `src/scripts/a11y.js`, its look in `src/styles/a11y.css`, both verbatim copies of `../platform/design` (decision 785); `src/scripts/header.ts` opens it, and the accessibility page has it once more. Its choices are more keys of that cookie (decision 635). The head script turns them, and what the device asks for, into attributes of `<html>` that `a11y.css` reads; a rule or script about reduced motion asks `data-motion`, not the media query. Text grows in rem: no line height or box for text in px.
- Band under the hero (`src/components/StackBand.astro`): the names, the links and the shapes of the logos are in `src/data/stack.ts` (GitHub's shape in `src/content/profiles.ts`), all from Simple Icons, unaltered, in the one grey of the text; no colours, no icon of ours. A key in `WITHOUT_LOGO` there takes a logo away and leaves the name. `src/data/stack-logos.md` has the source, licence and brand rule of each, and whether we follow the rule or show the logo by decision of the owner. `pnpm test` compares the two and holds the sha256 of each shape. It moves without JavaScript, so its styles ask the media query for reduced motion besides `data-motion`.
- Fonts: Archivo, and Sometype Mono for figures, self-hosted (`@fontsource-variable`). Tokens: a verbatim copy of `../platform/design/tokens.css`.
- Link preview: the build draws `/og.png` from the bundle (`src/og/picture.ts`, WEB-12); text becomes outlines of the Archivo file, so no machine font is used.
- Button back to the top (`src/components/BackToTop.astro`, `src/scripts/top.ts`): in the sticky box of the disclaimer bar, so it stands above it at any height. It hides over everything between `main` and the end of `.footer .last`, so that block stays the last one of the footer.
- Content policy: Astro writes the hashes of its scripts into a meta tag of each page (`security.csp`). It does not hash an `is:inline` script: one after that tag needs `Astro.csp.insertScriptHash`; `pnpm test:dist` finds a missing one. Only the feedback page lets another origin in (Cloudflare, with `Astro.csp` in its own file).
- Package manager: pnpm. Node 24 or newer; `.nvmrc` pins 26. Dev port 4321.
- Go in `simulator` and `api`; Rust in `cms` and `auth`; neither in this repo. No second framework, no UI framework islands unless the owner decides otherwise.

## Commands

```bash
pnpm install              # install dependencies
pnpm dev                  # Astro dev mode on :4321
pnpm lint                 # eslint
pnpm check                # astro check (types)
pnpm test                 # unit tests: content rules, pinned facts, i18n keys, links, link preview, tokens
pnpm build                # static output in dist/
pnpm preview              # serve dist/ on :4321 (standalone mode)
pnpm test:dist            # build, then guard dist/ (no fetch/WebSocket/backend outside the feedback script, local assets)
pnpm e2e                  # Playwright (needs a prior pnpm build; previews dist/ on :4331, PW_MOCK_PORT overrides; the live link test needs explicit LIVE_*_URL, see SETUP.md)
pnpm sync:upstream        # copy tokens.css, a11y.css and a11y.js from ../platform, logos from ../assets (needs git lfs pull)
pnpm sync:upstream:check  # fail if a copy differs from its source (sha256)
bash ../platform/scripts/check-secrets.sh .   # secrets scan
```

## Contracts

- `../platform/contracts/cms/openapi.yaml` is used for types (`src/content/schema.d.ts`, `pnpm gen:types`) and by `scripts/content-pull.ts`; the feedback page calls its `/api/v1/feedback` (WEB-14), and no other page makes a REST or WebSocket call (WEB-07).
- `/bundle.sha256` is the sha256 of the bundle the site was built from; cms reads it to show a release as live (ADR 0016).
- Texts, station facts, navigation, footer, app cards and story order come from `src/content/bundle.json` (WEB-10), which `cms` commits on publish, straight to `main`; never edit it by hand.
- The texts of `/tentang/` and `/aksesibilitas/` are formatted text (CMS-17): a tree in the contract that `src/components/RichText.astro` draws, never HTML. They come from `pages` in the bundle once somebody has changed the page in the admin, and until then from `src/content/pages.json`. That file is ours to edit; the first drafts of `cms` are a copy of it, so take it over there too (`pnpm sync:upstream` in `cms/e2e`). For a page that the bundle already has, an edit here changes nothing: it is made in the admin.
- What the texts may not say: `test/content-rules.json`, a copy of `../platform/contracts/cms/content-rules.json` that `cms` follows too (decision 281). `pnpm test` runs its cases and fails on drift; change the contract first.
- Link targets (dashboard, viewer, API docs, CMS) and the site's own address (`PUBLIC_WEB_URL`) come from build-time env names in `.env.example`.
- Station facts: every fact with a public source URL (WEB-06).
- Architecture section must match [ARCHITECTURE](../platform/docs/ARCHITECTURE.md) (WEB-04).
- Message keys/catalogs follow [ADR 0009](../platform/docs/decisions/0009-i18n-id-first.md).

## Rules

- No credentials in any file, prompt, commit or log.
- No internal systems, credentials or non-public data; data only from public https://www.jakartamrt.co.id
  and https://bisnis.jakartamrt.co.id (decision 127).
- The "Tentang Stasiun" description and its Metromini integration are not used for Bundaran HI.
- Disclaimer visible without scrolling at 1280x800, 1440x900 and 390x844 (NFR-10); UI copy ID first, EN equal.
- Go and Rust never in this repo; one main framework (Astro).
- Tokens, header, menus and disclaimer bar follow [DESIGN](../platform/docs/DESIGN.md).
- Public repo. CI publishes the image of green `main` to GHCR; the hosted stack is in `platform/deploy` (ADR 0015).
- Conventional Commits, one logical change per commit, no co-author lines.
- Changes reach `main` by a pull request (owner, 2026-12-24), which replaces "push to `main`" in older rules: one branch per topic; `gh pr create --assignee @me` with what, why, evidence and before/after; an independent reviewer agent comments and its findings are mended; with green CI a merge commit, then the branch is deleted. Small useful PRs, never a force-push; on conflicts merge `main` into the branch.
- Run `bash ../platform/scripts/check-secrets.sh .` before every commit.

## Requirements

Binding docs (in the private companion repo `platform`, members only):
[PRD](../platform/docs/PRD.md), [ARCHITECTURE](../platform/docs/ARCHITECTURE.md),
[DESIGN](../platform/docs/DESIGN.md), [ADR 0003](../platform/docs/decisions/0003-repo-split-and-org.md),
[ADR 0006](../platform/docs/decisions/0006-sibling-clone-orchestration.md),
[ADR 0009](../platform/docs/decisions/0009-i18n-id-first.md).

Standalone mode (NFR-17): static build needs no backend; `pnpm preview` or any static server (WEB-07).

| ID | Gist |
|---|---|
| WEB-01 | Landing explains what/why/how, in Bahasa Indonesia and in English |
| WEB-02 | Disclaimer visible without scrolling |
| WEB-03 | Links to dashboard, 3D viewer, API docs and CMS (configurable URLs); no sign-in on the page (decision 251) |
| WEB-04 | Architecture overview section matching ARCHITECTURE.md |
| WEB-06 | Bundaran HI station facts, each with public source link |
| WEB-07 | Static build, no server runtime; the container may build it again from a new release (ADR 0016); no page calls a service but the feedback one (decision 630) |
| WEB-08 | Phase 2: covers Dukuh Atas (interchange), links to station switcher |
| WEB-09 | Phase 3: covers line overview, links to it |
| WEB-10 | Navigation, footer, app cards and story order come from the bundle; hidden entries are not rendered |
| WEB-11 | Texts about a local computer only in local mode: an app address unset or on localhost (decision 256) |
| WEB-12 | Link preview picture drawn by the build from the bundle, 1200×630 (decision 277); site address from the environment (decision 284) |
| WEB-13 | Every page in both languages, Indonesian from `/` and English below `/en/`, complete without JavaScript, with its own title, description, canonical and reciprocal `hreflang`; an Indonesian page opened from outside the site leads to its English one for somebody who chose English in any app (decision 581); `/robots.txt` and `/sitemap.xml` with all of them |
| WEB-14 | Feedback page: a form that needs no account and no name, the state of an entry by its code, and what was published, all from `cms` in the browser (decision 630). Closed or without an answer: a line says so. A link to GitHub Discussions is always there. What others wrote gets in with `textContent` only. Cloudflare's check loads once somebody fills in the form |
| WEB-15 | Accessibility panel behind one header button on every page, kept for every app; a choice only adds to what the device asks for (decision 635). `/aksesibilitas/` and `/en/accessibility/` say what works and what is missing, in all apps: whoever changes that changes the list and its date |
| WEB-16 | `/tentang/` and `/en/about/`: what this is, how it was built, sources and licences, which state of the station the model shows (just before 18 February 2026), known faults, changes, contact; in our own texts no e-mail address and no link to the private `platform`. The faults follow `../platform/docs/research/street-reality.md`: whoever corrects one in the model takes it off the list. A change that visitors notice gets a line, ten at most |

Applicable NFRs: NFR-09 (i18n ID/EN), NFR-10 (disclaimer), NFR-12 (data
provenance), NFR-13 (no credentials), NFR-14 (public, hosted), NFR-16 (one framework), NFR-17
(standalone), NFR-18 (CI quality gates), NFR-20 (desktop Chrome macOS, >= 1280x800), NFR-23 (no
official-product impression).
