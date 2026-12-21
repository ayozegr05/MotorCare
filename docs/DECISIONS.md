# Decision Log

Chronological, ADR-style record. Each entry: context → decision → consequences.
New decisions are appended; old ones are amended only with a dated note.

## D0 — 2026-12-21 — Phase 0 foundation

### Stack: Expo + React Native + TypeScript

**Context.** Owner's existing experience; need fast iteration and a
portfolio-quality native app.
**Decision.** Expo SDK 58, Expo Router, TypeScript `strict`.
**Consequences.** Continuous Native Generation: `ios/`/`android/` are never
committed; native behavior is configured via `app.json` + config plugins.

### Persistence: expo-sqlite + own migration runner

**Context.** Local-first requirement; durable structured data; must stay ready
for future schema evolution.
**Decision.** `expo-sqlite` sync API behind `getDatabase()`; versioned via
`PRAGMA user_version` and an append-only migration list in `src/db/migrations.ts`.
**Consequences.** No ORM — SQL stays explicit and migrations are reviewable.
Preferences (language) go to AsyncStorage, not SQLite.

### i18n: i18next + react-i18next + expo-localization

**Context.** ES/EN required from day one with persisted user choice and device
fallback.
**Decision.** Bundled JSON resources per language; `initI18n()` awaited before
first render; preference `system|en|es` in AsyncStorage.
**Consequences.** Fallback language is **English** (`en`) when the device
language is unsupported — chosen as the conventional neutral default, easy to
revisit. `intl-pluralrules` is imported defensively for older Hermes builds.

### Template trimmed to a minimal base

**Context.** `create-expo-app` (SDK 58 default template) ships demo screens and
heavy optional deps (reanimated, gesture-handler, worklets, @expo/ui,
glass-effect, symbols, web support, …).
**Decision.** Removed demo screens/components and every dependency the Phase 0
app does not use — including the **web target** (`react-native-web`,
`react-dom`, `web` config/script).
**Consequences.** Smaller install, less noise in a portfolio repo. A web
version remains on the future-possibilities list; re-adding it later is a
dependency + config change, not a rewrite. Reanimated/gesture-handler will
likely return when the UI needs them.

### Scope deliberately excluded

No backend, no auth, no cloud sync, no domain tables, no feature screens.
Phase 0 delivers the foundation only: scaffold, i18n, DB runner, tooling, docs.

### Naming

Product, repo and folder name: **MotorCare** (camel-case brand). Technical
identifiers that require lowercase use `motorcare` (npm package name, Expo
slug, Android package `com.ayozegr05.motorcare`, URL scheme).

### Git conventions

- Repo-local identity: `Ayoze Gómez Rosa <ayozegr05@gmail.com>` for both author
  and committer. No co-author trailers.
- Work happens on phase branches (`phase-0/project-foundation`), reviewed via
  PR; the agent never merges.
- The auto-generated `create-expo-app` initial commit was amended to fix its
  authorship (it had picked up the machine's global noreply identity) — it was
  a local-only root commit, never pushed.

## Open questions

Tracked in [follow-ups.md](follow-ups.md).
