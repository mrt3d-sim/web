# Astro rules

- Static output only (`output: 'static'`); no SSR adapter, no API routes, no runtime fetch (WEB-07).
- TypeScript strict. Named exports, except Astro pages and layouts.
- Zero client JS by default; add a script only for the header menus, the splash, the head script that applies and strips `?theme=&lang=` (decision 144), and purposeful motion that respects reduced motion and leaves content readable without it (decision 140).
- All visible text comes from message catalogs, Indonesian default, English equal; every key exists in both (NFR-09, ADR 0009).
- Disclaimer: one fixed bar at the bottom of the viewport, one line in the active language only, 32 px down to 360 px; below 360 px it may wrap to two lines (decisions 131, 142, 151; DESIGN.md "Disclaimer").
- Colors, type and spacing come from `src/styles/tokens.css` (synced from ../platform, never edited here); no hard-coded hex in components except the flags.
- Station facts live in one data file; each entry has a `source` URL on public jakartamrt.co.id (main or business site) with its access date; assumptions are labelled. No entry from the excluded Bundaran HI "Tentang Stasiun" content.
- Link targets for dashboard, viewer and API docs read from env names listed in `.env.example`, with local defaults (ports in ARCHITECTURE.md).
- Sentence case in headings and labels.
