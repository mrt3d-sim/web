# Setup (web only)

Concept/demo — not an official MRT Jakarta product; data simulated.

Full MacBook bootstrap (Homebrew, Node, pnpm, gh, folder layout): see
[../platform/docs/SETUP-MACBOOK.md](../platform/docs/SETUP-MACBOOK.md). Below is only what `web` needs.

1. Clone as a sibling of `platform` in `~/code/mrt3d-sim/` (default; any sibling folder works):
   ```bash
   cd ~/code/mrt3d-sim
   gh repo clone mrt3d-sim/web
   cd web
   git config user.name didapatria && git config user.email 55367940+didapatria@users.noreply.github.com
   ```
2. Tools: `brew install node@24 pnpm`. node@24 is keg-only: add `/opt/homebrew/opt/node@24/bin` to PATH (see the platform guide). Astro version is pinned in Phase 1 via `package.json`; no global npm installs (use `pnpm dlx` or project devDependencies, planned).
3. Env: `cp .env.example .env` and adjust link targets if needed.
4. Install and run (planned — Phase 1): `pnpm install && pnpm dev` then open http://localhost:4321.
5. Standalone: `pnpm build && pnpm preview`; no backend required.

Verify the skeleton today: `bash ../platform/scripts/check-doc.sh CLAUDE.md Purpose Stack Commands Contracts Rules Requirements`.
