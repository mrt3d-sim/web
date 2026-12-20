---
description: Run all checks (lint, types, tests, build, secrets) for web
---

Run sequentially and report pass/fail per step (as in `.github/workflows/ci.yml`):

1. `pnpm lint`
2. `pnpm check`
3. `pnpm test`
4. `pnpm test:dist`
5. `pnpm e2e`
6. `bash ../platform/scripts/check-secrets.sh .`
