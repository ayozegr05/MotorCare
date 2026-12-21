# MotorCare

Local-first vehicle care and maintenance tracker for Android and iOS. MotorCare
helps you monitor engine oil level, record top-ups, track oil consumption and
possible leaks, and keep a full history of maintenance, parts, tires and
ownership costs — with reminders so nothing is forgotten.

Built with Expo, React Native and TypeScript. All data lives on-device in
SQLite. No account, no backend, no cloud — your garage is yours.

## Status

**Phase 1 — vehicle garage.** The app currently supports:

- Create, view, edit and archive multiple vehicles (cars and motorcycles).
- Select a persisted active vehicle.
- Update the current odometer (km or mi, stored canonically in km).
- English and Spanish UI with persisted language preference.

Up next: Phase 2 — oil monitoring. See [docs/ROADMAP.md](docs/ROADMAP.md).

## Stack

- Expo SDK 58 / React Native 0.88 / TypeScript (strict)
- Expo Router (file-based navigation, `src/app/`)
- expo-sqlite — durable local storage with a versioned migration runner
- i18next + react-i18next + expo-localization — EN/ES, device fallback,
  persisted user preference
- expo-notifications — reserved for maintenance reminders (Phase 3)
- Jest + jest-expo, ESLint (eslint-config-expo) + Prettier

## Getting started

```bash
npm install
npx expo start        # Metro dev server
npm run android       # Android emulator / device
npm run ios           # iOS (requires macOS)
```

`expo-sqlite` and `expo-notifications` are native modules. They work inside
Expo Go for quick iteration; a development build
(`eas build --profile development`) is recommended once persistence and
notifications are exercised seriously.

## Scripts

| Command                | Purpose                 |
| ---------------------- | ----------------------- |
| `npm run lint`         | ESLint via `expo lint`  |
| `npm run typecheck`    | `tsc --noEmit` (strict) |
| `npm test`             | Jest unit tests         |
| `npm run format`       | Prettier write          |
| `npm run format:check` | Prettier check (CI)     |

## Project structure

```
src/
  app/            Expo Router screens (routes only)
  components/     Reusable UI components
  constants/      Theme tokens (colors, spacing, fonts)
  db/             SQLite access + migration runner
  features/       Domain modules (vehicles, …): types, validation,
                  repository, hooks — kept out of route files
  hooks/          Shared hooks (theme, color scheme)
  i18n/           i18n init, language storage, en/es resources
  lib/            Pure helpers (locale-aware formatting)
docs/           Product, roadmap, architecture, decisions
```

## Documentation

- [docs/PRODUCT.md](docs/PRODUCT.md) — vision, priorities, domain model
- [docs/ROADMAP.md](docs/ROADMAP.md) — phased delivery plan
- [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md) — technical design
- [docs/DECISIONS.md](docs/DECISIONS.md) — decision log (ADR-style)
- [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md) — workflow and conventions
- [docs/follow-ups.md](docs/follow-ups.md) — open questions and pending work

## License

MIT — see [LICENSE](LICENSE).
