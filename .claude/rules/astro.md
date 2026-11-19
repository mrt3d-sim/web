# Astro rules

- Static output only (`output: 'static'`); no SSR adapter, no API routes, no runtime fetch (WEB-07).
- TypeScript strict. Named exports, except Astro pages and layouts.
- Zero client JS by default; add a script only for the language toggle and the splash.
- All visible text comes from message catalogs, Indonesian default, English toggle; every key exists in both (NFR-09, ADR 0009).
- Disclaimer component sits in the sticky header under the sign band and in the footer (DESIGN.md "Disclaimer").
- Colors, type and spacing come from the CSS tokens in DESIGN.md; no hard-coded hex in components.
- Station facts live in one data file; each entry has a `source` URL on public jakartamrt.co.id. No entry from the excluded Bundaran HI "Tentang Stasiun" content.
- Link targets for dashboard, viewer and API docs read from env names listed in `.env.example`, with local defaults (ports in ARCHITECTURE.md).
- Sentence case in headings and labels.
