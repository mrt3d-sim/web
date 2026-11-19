# Setup (web only)

Concept/demo — not an official MRT Jakarta product; data simulated.

Full MacBook bootstrap (Homebrew, Node, pnpm, gh, folder layout): see
[../platform/docs/SETUP-MACBOOK.md](../platform/docs/SETUP-MACBOOK.md). Below is only what `web` needs.

1. Clone as a sibling of `platform` (any parent folder works, e.g. `~/code/mrt3d-sim/`):
   ```bash
   gh repo clone mrt3d-sim/web
   cd web
   git config user.name didapatria && git config user.email 55367940+didapatria@users.noreply.github.com
   ```
2. Tools: Node LTS and pnpm (`brew install node@24 pnpm`; see the platform guide for PATH).
3. Env: `cp .env.example .env` and adjust link targets if needed.
4. Install and run (planned — Phase 1): `pnpm install && pnpm dev` then open http://localhost:4321.
5. Standalone: `pnpm build && pnpm preview`; no backend required.

Verify the skeleton today: `bash ../platform/scripts/check-doc.sh CLAUDE.md Purpose Stack Commands Contracts Rules Requirements`.
