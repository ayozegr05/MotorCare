# Contributing

## Team workflow

- **Owner** (ayozegr05) reviews and manually merges pull requests.
- **ChatGPT** — product architect and first technical auditor.
- **Devin** — implementation engineer.
- **Codex** — independent second technical auditor.

Agents never merge pull requests and never commit under their own identity.

## Git rules

- Repo-local identity for every commit:
  `Ayoze Gómez Rosa <ayozegr05@gmail.com>` (author and committer).
  No `Co-authored-by` trailers.
- Small, descriptive commits on a dedicated branch (`phase-N/<slug>` or
  `feat/<slug>`).
- Never rewrite history that has been pushed; never delete unrelated files.
- Open a PR against `main`; wait for review.

## Code conventions

- TypeScript strict mode; no `any` without justification.
- All user-facing strings go through `t()` / i18n — never hardcode copy in
  components. Keep `en` and `es` resources key-identical (tested).
- Format dates, numbers, currency and units via `src/lib/format.ts`.
- Route files in `src/app/` stay thin; logic lives in feature/lib modules.
- Migrations are append-only — never edit a shipped migration.

## Before committing

```bash
npm run lint
npm run typecheck
npm run format
npm test
git diff --check
```

CI enforces the same checks on every PR.

## Documentation

Keep `docs/` in English. Update DECISIONS.md when making a notable choice and
follow-ups.md when leaving an open question.
