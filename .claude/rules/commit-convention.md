# Commit Convention

Conventional Commits: `feat(scope):`, `fix(scope):`, `chore:`, `docs:`, `refactor(scope):`, `style(scope):`.
Subject under 72 chars, one logical change per commit, no co-author lines.
Before every commit run `bash ../platform/scripts/check-secrets.sh .`; changes reach `main` by a pull request (`CLAUDE.md`).
