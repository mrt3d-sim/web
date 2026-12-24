# Astro rules

- Static output only (`output: 'static'`); no SSR adapter, no API routes at run time, no fetch from the page (WEB-07), except that the feedback page calls `cms` (decision 630); a file that the build makes, like `og.png` or `bundle.sha256`, is fine (WEB-12). Live content comes from building again in the container (`start.sh`, ADR 0016), never from rendering on request.
- TypeScript strict. Named exports, except Astro pages and layouts.
- Zero client JS by default; add a script only for the header menus, the head script that applies and strips `?theme=&lang=` (decision 144), leads `?lang=` to the page of that language (WEB-13) and also follows the cookie of all apps (580), and purposeful motion that respects reduced motion, asked for by the system or in the accessibility panel, and leaves content readable without it (decision 140).
- Content comes from `src/content/bundle.json` (`cms`; types from its contract); never edit that file by hand. Only the disclaimer, interface texts, the architecture diagram and the recording graph stay in the message catalogs (decision 257). Indonesian default, English equal; every key exists in both and in one place only (NFR-09, ADR 0009).
- Texts about a local computer render only when `isLocal` is true (WEB-11, decision 256).
- Disclaimer: one fixed bar at the bottom of the viewport, one line in the language of the page only (the 404 page carries the English one in its text), 32 px down to 360 px; below 360 px it may wrap to two lines, and at any width when larger text is chosen (decisions 131, 142, 151; DESIGN.md "Disclaimer").
- Colors, type and spacing come from `src/styles/tokens.css` and `a11y.css` (synced from ../platform, never edited here); no hard-coded hex in components except the flags.
- Station facts come from the bundle; each entry has a `source` URL on public jakartamrt.co.id (main or business site) with its access date; assumptions are labelled. No entry from the excluded Bundaran HI "Tentang Stasiun" content.
- Link targets for dashboard, viewer, API docs and CMS read from env names listed in `.env.example`, with local defaults (ports in ARCHITECTURE.md).
- Sentence case in headings and labels.
