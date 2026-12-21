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

## D1 — 2026-12-21 — Phase 1 vehicle garage

### Odometer stored as REAL kilometres

**Context.** Odometer must be canonical (km) but also support mile input.
**Decision.** `odometer_km REAL`; conversion at the boundary via the exact
factor 1 mi = 1.609344 km (`src/features/vehicles/units.ts`).
**Consequences.** REAL preserves sub-kilometre precision so a mi→km→mi
round-trip loses nothing visible (tolerance ~1e-6 documented in tests). INTEGER
was rejected: it would silently truncate ~0.3 km per typical mi entry.

### Archive instead of delete

**Context.** Future oil/maintenance/expense records will reference vehicles.
**Decision.** `archived_at` timestamp; archived rows are excluded from the
default list, preserved in storage, and cannot be the active vehicle.
Permanent deletion is intentionally not implemented.
**Consequences.** Historical integrity is guaranteed; a future "purge" feature
would be a separate, explicit design decision.

### Active vehicle in AsyncStorage

**Context.** Active selection is an app preference, not domain history.
**Decision.** `@motorcare/active-vehicle-id` key; `resolveActiveVehicleId`
validates against the repository on each read and clears dangling values
(archived/missing). First-created vehicle becomes active when none is set.
**Consequences.** Consistent with the language-preference pattern; no extra
table, no global state library.

### Feature module layout

**Context.** Business logic must stay out of route files.
**Decision.** `src/features/vehicles/` holds types, validation, units,
repository, active-vehicle preference and React hooks; routes compose them.
**Consequences.** Pure domain/repository code unit-tests without native
modules (explicit db parameter, `VehicleDatabase` interface seam).

### Photo picker deferred

**Context.** `photo_uri` exists in the schema (nullable).
**Decision.** No picker in Phase 1 — implementing it cleanly needs
`expo-image-picker` + permissions UX. Tracked in follow-ups.md.

## Open questions

Tracked in [follow-ups.md](follow-ups.md).
