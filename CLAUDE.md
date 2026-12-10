# Project rules

## Workflow
- Merge pull requests directly (squash) as soon as all CI checks (lint, typecheck, tests, build) pass — no need to ask first. If checks fail, fix them; never merge red.
- After a merge, restart the working branch from the latest `main`.

## Development
- Test-driven development: write or update the test first, see it fail, then implement (Vitest).
- Before every commit run `npm run check` (ESLint + TypeScript + unit tests) and `npm run build`; run `npm run e2e` for changes to the voice flow.
- Clean Architecture: `domain` → `application` → `infrastructure` / `ui`, with `main.ts` as the composition root. Inner layers never import outer ones (enforced by ESLint).

## Language
- Everything user-facing (UI, messages, README, PRs, commits) is in English. German remains available only as a speech-language option.
