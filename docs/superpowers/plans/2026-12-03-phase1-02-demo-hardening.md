# web — M1.8 demo hardening plan (2026-12-03)

Source: `../platform/prompts/02-demo-hardening.md`. Prerequisites checked: PROGRESS "Current
status" marks every M1.x lane done (viewer M1.6 done 2026-11-23).

Web scope is one item. "Fix only if seen in rehearsal" (splash `inert`) is not in scope unless
platform P5/P6 reports it.

## W1 — live viewer-link check

Source: web M1.7 acceptance ("Viewer link live check waits for M1.6").

1. Red: add `{ testId: 'link-viewer', marker: '.scene-slot' }` to `TARGETS` in
   `e2e/live-links.spec.ts` (`.scene-slot` is the viewer's React-rendered `<main>`, viewer
   `src/App.tsx`). Run `LIVE_LINKS=1` with web + dashboard + api-docs up but viewer down: the viewer
   test fails (connection refused), the two others pass.
2. Green: bring up compose `viewer` profile from `../platform`
   (`docker compose --profile viewer up -d --no-deps --wait viewer`); re-run: 3/3 pass.
3. Gate: `pnpm lint`, `pnpm check`, `pnpm test`, `pnpm test:dist`, `pnpm e2e` (live skipped),
   check-secrets; commit `test(web): ...`; push; CI green on HEAD.
4. Acceptance: append an M1.8 note to `docs/acceptance/2026-11-22-m1.7-web.md` (viewer live: pass);
   print handoff block for PROGRESS.

## File safety

Writes only in `web/` and the scratchpad. No `CI=1` pnpm in this checkout. Compose commands run from
`../platform` but write nothing there.
