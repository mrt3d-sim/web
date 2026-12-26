# Setup (web only)

Concept/demo — not an official MRT Jakarta product. All operational data is simulated.

No access to `platform`? The README's Run it steps are enough.

Full MacBook bootstrap (Homebrew, Node, pnpm, gh, folder layout): see
`../platform/docs/SETUP-MACBOOK.md` in the private companion repo `platform` (members only). Below is only what `web` needs.

1. Clone as a sibling of `platform` (private companion repo, members only) in `~/code/mrt3d-sim/`
   (default; any sibling folder works):
   ```bash
   cd ~/code/mrt3d-sim
   git clone https://github.com/mrt3d-sim/web
   cd web
   git config user.name "Your Name" && git config user.email you@example.com
   ```
2. Tools: Node 24 or newer; `.nvmrc` pins 26 (`nvm use`, or `brew install node`). pnpm via Homebrew (`brew install pnpm`): Node 26 ships no corepack; the repo pins `pnpm@11.9.0` in `package.json`. No global npm installs.
3. Env: `cp .env.example .env` and adjust link targets if needed (defaults are the local ports). `pnpm build` fails when one of the four app addresses is missing; an older `.env` needs `PUBLIC_CMS_URL` added. `PUBLIC_WEB_URL`, the address of this site without a path, may stay on its local default; the build stops when it is not an http(s) address. The `CMS_*` names may stay empty.
4. Install: `pnpm install`.
5. Upstream copies (only when they change): `pnpm sync:upstream` copies `tokens.css`, `a11y.css` and `a11y.js` from `../platform` and the light and dark logo from `../assets`; run `git lfs pull` there first. `pnpm sync:upstream:check` verifies them.
   `pnpm gen:types` regenerates `src/content/schema.d.ts` after a change of `../platform/contracts/cms/openapi.yaml`.
   Content: `src/content/bundle.json` comes from `cms`, which commits it on publish. To fetch it by hand, set `CMS_URL` in `.env` and run `pnpm content:pull`; with `--preview` (needs `CMS_PREVIEW_KEY`) it writes the drafts, only to look at: `git checkout src/content/bundle.json` undoes it.
6. Develop: `pnpm dev`, then open http://localhost:4321.
7. Standalone: `pnpm build && pnpm preview`; no backend required. `pnpm test:dist` guards the build output.
   The feedback form (`/masukan/`) shows only while `cms` answers at `PUBLIC_CMS_URL` and has the two Turnstile keys, `CMS_TURNSTILE_SITE_KEY` and `CMS_TURNSTILE_KEY`. A stack of `make up` has Cloudflare's test keys, which let everybody pass. The browser tests answer for both services themselves.
8. Docker: from `../platform`, `docker compose --profile web up -d --build web`; page at http://localhost:4321 (not `127.0.0.1`: the apps share theme and language in a cookie of the host name), health at `/healthz`. Stop with `docker compose --profile web down`.
9. Hosting: the live site is https://mrt3d.didapatria.com. After each green run on `main` that changes more than documents, CI publishes the image `ghcr.io/mrt3d-sim/web` (tags `main` and the commit SHA, `linux/amd64`). It is built for the stand-in domain `base-domain.invalid`; when the container starts, `start.sh` replaces that by `BASE_DOMAIN`, a domain in lower case such as `sim.example.org`. Without `BASE_DOMAIN` that image does not start.
   `/robots.txt` allows everything and names `https://BASE_DOMAIN/sitemap.xml`, which lists every page in both languages; the owner can give that address to a search console.
   The page then has the address `https://BASE_DOMAIN` and links to `dash.`, `3d.`, `docs.` and `cms.` on the same domain. For other addresses, build the image yourself with the build args `PUBLIC_WEB_URL`, `PUBLIC_DASHBOARD_URL`, `PUBLIC_VIEWER_URL`, `PUBLIC_API_DOCS_URL` and `PUBLIC_CMS_URL`; such an image needs no `BASE_DOMAIN`.
   Live content (ADR 0016): with `CMS_URL` set (in a stack `http://cms:8082`), the container asks cms every `WEB_LIVE_SECONDS` (30) for its latest release; when that differs from `/bundle.sha256`, it builds the site again inside the container (a few seconds; about 400 MB of memory) and copies it over what it serves. A release that does not build, or a cms that does not answer, leaves the site as it is; the log says so once. `bash scripts/live-check.sh <image>` checks this with a stand-in cms (CI runs it).

Verify everything: `pnpm lint && pnpm check && pnpm test && pnpm test:dist && pnpm e2e`. The e2e run starts its own preview on port 4331 (compose holds 4321); set `PW_MOCK_PORT` to use another.

Content changes: a cms release may change any list, order or text of the bundle, so tests derive what they expect from `src/content/bundle.json` and never pin its values (only the facts that `pinned_facts` of the content rules names). CI runs every test a second time after `node test/vary-bundle.ts`, which makes a content-only change of the bundle; to do the same by hand, run it, the tests, then `git checkout src/content/bundle.json`.

Live links: the tests that follow the app links of a running stack, and check that a choice of theme and language holds in every app (decision 580), are skipped unless `LIVE_LINKS=1` is set, and then they stop unless every address is given: `LIVE_WEB_URL`, `LIVE_DASHBOARD_URL`, `LIVE_API_DOCS_URL`, `LIVE_VIEWER_URL` and `LIVE_CMS_URL`. None has a default, so a run reaches no stack that you did not name. They only open pages and sign nobody in, so they may also run against the live site after a deploy, one at a time:

```sh
D=mrt3d.didapatria.com
pnpm build && LIVE_LINKS=1 LIVE_WEB_URL=https://$D LIVE_DASHBOARD_URL=https://dash.$D LIVE_API_DOCS_URL=https://docs.$D \
  LIVE_VIEWER_URL=https://3d.$D LIVE_CMS_URL=https://cms.$D pnpm exec playwright test e2e/live-links.spec.ts --workers=1
```
