# Public cleanup (web) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans (inline, per
> `../platform/prompts/03-public-cleanup.md`). Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the real MRT Jakarta logo in `web` with the original "MRT3D Sim" project mark from
`../assets`, sync the splash rebuilt from that mark, remove the logo download script, and clear the
public-release scan in this repo.

**Architecture:** No new code paths. `../assets/dist/brand/logo-white.{png,provenance.json}` are copied
over `src/assets/brand/` (same file names, same `SignBand.astro` import); `pnpm sync:upstream` copies
the new `dist/splash.lottie` (markers contract unchanged, guarded by `sync:upstream:check`). A unit test
pins the brand files to the original mark.

**Tech Stack:** Astro (static), vitest, Playwright.

**Spec:** `../platform/prompts/03-public-cleanup.md` (owner decisions 2026-11-23; F5, F6);
`../assets/docs/superpowers/plans/2026-12-03-public-cleanup.md` (Task 3 outputs).

## Global Constraints

- No breaking changes: same file names (`src/assets/brand/logo-white.png`,
  `logo-white.provenance.json`, `public/splash.lottie`, `src/splash/splash-markers.json`), ports,
  commands, message keys (`brand.logo.alt` stays).
- Splash markers `intro 0–72`, `loop 72–120`, `outro 120–135`, `reducedMotionFrame 72`; size ≤ 300,000 B; timing gates unchanged.
- Disclaimer verbatim, station names, public-source citations kept.
- `.claude/` is owner-edited: F6 goes out as a patch file in the scratchpad.
- No history rewrite. check-secrets before every commit; push `main` after each commit.
- Scan command (prompt 03) returns only `.claude/rules/data-safety.md` (owner patch) afterwards.

## Review Focus

- Logo PNG is now 746×144 (aspect ≈ 5.2) instead of 1841×518: sign band at 1280 px must not overflow → existing e2e `header scrollWidth <= clientWidth` covers it.
- Provenance file must not keep the jakartamrt.co.id logo URL → brand test asserts no `url` key and no `jakartamrt` text.
- Local brand copy drifting from `../assets` → brand test compares sha256 when `../assets` is present.
- Alt text still "MRT Jakarta" (implies the official logo) → e2e asserts `MRT3D Sim`.
- Splash drift after assets rebuild → `test/sync-upstream.test.ts` (`--check`) is red until synced.

---

### Task 1: Sync splash rebuilt from the project mark

**Files:** Modify: `public/splash.lottie` (via `pnpm sync:upstream`)

- [ ] Step 1: `pnpm test test/sync-upstream.test.ts` → FAIL (drift: sha256 mismatch).
- [ ] Step 2: `pnpm sync:upstream`.
- [ ] Step 3: `pnpm test` → PASS; `pnpm sync:upstream:check` → exit 0.
- [ ] Step 4: Commit `feat(web): sync splash rebuilt from original project mark`.

### Task 2: Original project mark in the sign band

**Files:**
- Create: `test/brand.test.ts`
- Modify: `src/assets/brand/logo-white.png`, `src/assets/brand/logo-white.provenance.json` (copied from `../assets/dist/brand/`),
  `src/i18n/id.json`, `src/i18n/en.json` (`brand.logo.alt` → `"MRT3D Sim"`), `e2e/disclaimer.spec.ts:88`
- Delete: the logo download script under `scripts/`

- [ ] Step 1: `test/brand.test.ts`:
  - provenance `note === 'original project mark'`, `name === 'MRT3D Sim project mark'`, no `url` key,
    raw text does not match `/jakartamrt/i`;
  - `sha256(logo-white.png) === provenance.sha256`;
  - if `../assets/dist/brand/logo-white.png` exists (not an LFS pointer): sha256 of both files equal;
  - no file under `scripts/` has `logo` in its name;
  - `id.json` and `en.json` `brand.logo.alt === 'MRT3D Sim'`.
  e2e: alt `'MRT3D Sim'`.
- [ ] Step 2: `pnpm test test/brand.test.ts` → FAIL.
- [ ] Step 3: Copy the two files, delete the script, set the alt text.
- [ ] Step 4: `pnpm test`, `pnpm build`, `pnpm e2e disclaimer` → PASS; look at the 1280×800 screenshot.
- [ ] Step 5: Commit `feat(web): replace MRT logo with original project mark`.

### Task 3: Neutral wording and F6 patch

**Files:**
- Modify: `CLAUDE.md` (line 24 "Astro dev mode on :4321"; line 48 "No internal systems, credentials or
  non-public data; data only from public https://www.jakartamrt.co.id."),
  `docs/superpowers/plans/2026-11-22-phase1-01e-web.md` (top line "Edited 2026-12-03 for public release;
  decisions unchanged."; Task 3 logo lines describe the logo copy without the download script)
- Create (scratchpad, not committed): `data-safety.patch` for `.claude/rules/data-safety.md` line 4 →
  "No internal systems or databases. Data only from public https://www.jakartamrt.co.id."
  (prompt 03 F6 intent, same wording as the assets patch, so the scan comes back clean).

- [ ] Step 1: Re-run the scan → only `.claude/rules/data-safety.md` remains.
- [ ] Step 2: Full gate: `pnpm lint && pnpm check && pnpm test && pnpm test:dist && pnpm e2e && pnpm sync:upstream:check`.
- [ ] Step 3: check-secrets, commit `docs: neutral wording for public release`, push.
- [ ] Step 4: Print the F6 patch and the handoff block for `platform` PROGRESS.
