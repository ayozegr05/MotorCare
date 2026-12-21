# MotorCare — Architecture

## Overview

Local-first mobile app. There is no backend, no authentication and no cloud
sync. All user data persists in an on-device SQLite database; preferences that
are not domain data (e.g. language) persist in AsyncStorage.

```
┌─────────────────────────────────────────────┐
│ UI (Expo Router screens + components)        │
│   react-i18next hooks ──► src/i18n           │
├─────────────────────────────────────────────┤
│ Domain modules (future: vehicles, oil, …)    │
├─────────────────────────────────────────────┤
│ Data layer                                   │
│   src/db/database.ts   lazy SQLiteDatabase   │
│   src/db/migrations.ts PRAGMA user_version   │
│   AsyncStorage         preferences only      │
└─────────────────────────────────────────────┘
```

## Directory layout

| Path              | Responsibility                                              |
| ----------------- | ----------------------------------------------------------- |
| `src/app/`        | Expo Router routes. Screens and layouts only — no logic.    |
| `src/components/` | Reusable UI (`ThemedText`, `ThemedView`, …).                |
| `src/constants/`  | Theme tokens: colors, spacing, fonts.                       |
| `src/db/`         | SQLite access and the migration runner.                     |
| `src/hooks/`      | Shared React hooks (theme, color scheme).                   |
| `src/i18n/`       | i18next init, language persistence, `locales/{en,es}.json`. |
| `src/lib/`        | Pure, framework-free helpers (formatting, calculations).    |

Domain feature modules (e.g. `src/features/vehicles/`) are added per phase;
screens in `src/app/` stay thin and delegate to them.

## Persistence

- **`src/db/database.ts`** exposes `getDatabase()`, a lazily opened
  `expo-sqlite` synchronous database (`motorcare.db`). Laziness keeps app
  start-up and unit tests free of native-module requirements. The connection
  is only cached after migrations succeed; failures close the handle and are
  retried on the next call.
- **`src/db/migrations.ts`** is the schema versioning mechanism. Migrations are
  an ordered, append-only list of `{ id, name, statements }`; each runs in its
  own transaction and `PRAGMA user_version` is updated inside that transaction
  before `COMMIT`. `applyMigrations(db, list)` is parameterized for unit
  testing without touching the registry.
- **AsyncStorage** holds app preferences only: the language preference
  (`@motorcare/language-preference`: `system | en | es`) and the active
  vehicle id (`@motorcare/active-vehicle-id`). Domain data never goes to
  AsyncStorage.

### `vehicles` table (migration 001)

| Column                     | Type    | Notes                                                |
| -------------------------- | ------- | ---------------------------------------------------- |
| `id`                       | INTEGER | PK autoincrement                                     |
| `vehicle_type`             | TEXT    | CHECK in `('car','motorcycle')`                      |
| `make`, `model`, `engine`  | TEXT    | required                                             |
| `year`                     | INTEGER | CHECK 1886–2100 (sanity bound; real rule is domain)  |
| `fuel_type`                | TEXT    | CHECK in finite set (petrol…unknown)                 |
| `odometer_km`              | REAL    | canonical km, `>= 0`; REAL preserves mi→km precision |
| `preferred_distance_unit`  | TEXT    | `'km'` (default) or `'mi'`; display/input only       |
| `photo_uri`, `notes`       | TEXT    | nullable — never placeholder strings                 |
| `created_at`, `updated_at` | TEXT    | ISO-8601 UTC                                         |
| `archived_at`              | TEXT    | null = active; set = archived (soft delete)          |

- **Soft delete.** `archiveVehicle` sets `archived_at`; the default garage
  query filters `archived_at IS NULL`. Rows are never physically deleted —
  future oil/maintenance/expense records will reference them. Permanent
  deletion is intentionally not implemented.
- **Repository.** `src/features/vehicles/repository.ts` takes the db handle as
  a parameter (testable with a fake, no native module needed) and uses bound
  parameters only.
- **Active vehicle.** Stored as `@motorcare/active-vehicle-id` in AsyncStorage;
  `resolveActiveVehicleId` validates it against the repository on every read
  and clears it when the vehicle is archived or missing.
- **Odometer canonicalization.** `distanceToKm`/`kmToDistance`
  (`src/features/vehicles/units.ts`) convert at the input/output boundary with
  the exact factor 1 mi = 1.609344 km; `odometer_km` is REAL so a mi input
  round-trips without losing precision.

### Data modeling rules

- Canonical storage: ISO-8601 dates, kilometres, litres, decimal prices in a
  documented currency. Localized output is a display concern (`src/lib/format.ts`).
- Vehicle-specific values (make, engine, intervals) are always data rows,
  never constants in code.
- Maintenance intervals are stored per vehicle and surfaced as
  "user-configured / manufacturer-informed", never as universal advice.

## Internationalization

- i18next + react-i18next, resources bundled as JSON per language
  (`en`, `es`). Key parity between languages is enforced by a unit test.
- Resolution order at start-up: persisted preference → device language
  (`expo-localization`) → fallback (`en`). `initI18n()` is awaited by the root
  layout before first render to avoid a visible language switch.
- `setLanguagePreference('system' | 'en' | 'es')` persists and applies.
- Plural rules: `intl-pluralrules` polyfill guarantees `Intl.PluralRules` on
  older Hermes versions.
- Dates/numbers/currency/units go through `src/lib/format.ts` (Intl APIs keyed
  by the active language); components must not hardcode formats or units.
- Declared locales (`CFBundleLocalizations` / Android resConfigs) are set via
  the `expo-localization` config plugin in `app.json`.

## Navigation

Expo Router, file-based, root at `src/app/`. Phase 0 uses a single-stack
layout; tabs or per-vehicle navigation are introduced when Phase 1 needs them.
Typed routes are enabled (`experiments.typedRoutes`).

## Testing

- Jest + jest-expo. Unit tests target pure logic: translation parity, the
  migration runner (via a fake `MigrationDatabase`), and format helpers.
- Tests import globals from `@jest/globals` explicitly (no reliance on ambient
  type injection under TS 6).
- Component/UI tests (e.g. Testing Library) may be added when there is UI worth
  asserting on; they are deliberately out of Phase 0 scope.

## CI

`.github/workflows/ci.yml` runs on push to `main` and on PRs: `npm ci`,
lint, typecheck, format check, tests. No native builds in CI for now.

## Known environment notes

- Developed on Windows; Android-first development is assumed (no macOS/Xcode
  locally). iOS behavior is expected to work but is verified on demand.
- Native builds (EAS/local) require owner approval before being run.
