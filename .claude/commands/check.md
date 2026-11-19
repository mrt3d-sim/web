---
description: Run all checks (lint, types, tests, build, secrets) for web
---

Run sequentially and report pass/fail per step (commands are planned — Phase 1):

1. `pnpm lint`
2. `pnpm check`
3. `pnpm test`
4. `pnpm build`
5. `bash ../platform/scripts/check-secrets.sh .`
