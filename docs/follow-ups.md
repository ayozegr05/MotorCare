# Follow-ups and open questions

Pending decisions, known limitations and deferred work. Add an item whenever a
choice is left open; remove it once resolved.

## Open questions

- **Fallback language**: currently `en` when the device language is
  unsupported. The first expected users are Spanish-speaking — revisit whether
  `es` should be the fallback instead. One-line change in `src/i18n/index.ts`.
- **Branch protection on `main`**: repository is new; no rulesets were created
  in Phase 0 (kept as an owner-side GitHub setting decision).
- **Exact alarm / notification permission strategy** for reminders (Phase 3):
  Android `SCHEDULE_EXACT_ALARM` policy and iOS critical-alert rules need a
  product decision before implementation.
- **Currency**: prices are stored with a currency code; the reference user's
  currency is EUR. Multi-currency support scope is undefined.
- **`Intl.PluralRules` on Hermes (RN 0.88)**: `intl-pluralrules` is imported
  defensively; verify on-device whether the polyfill is still needed.
- **`reactCompiler` experiment**: enabled per the SDK 58 template default;
  keep an eye on bundle size/behavior and disable if it causes issues.

## Deferred work

- **Edit-mode reminder-to-record auto-link**: deliberately not implemented
  (owner decision, 2025-12-30). The designed flow — registering the
  maintenance from the reminder's own sheet — auto-links already; the
  residual gap (registering through the maintenance section directly, then
  editing a `started_now` reminder) is recoverable with one tap in the
  picker. Revisit only if real usage shows registration habitually happens
  outside the sheet; the parked design was a visible one-tap suggestion in
  the edit form, never silent overwriting of an explicit baseline choice.
- **Usage-rate estimation for km-based reminders**: km intervals are
  informational only today — the app never knows the live odometer. The
  proper fix (projecting due dates from the owner's own reading history) is
  specced in `docs/KM-ESTIMATION-REMINDERS.md`; implement before or alongside
  Phase 3 push notifications.

- **Vehicle photo picker**: `photo_uri` exists in the schema (nullable) but
  Phase 1 ships no picker — it needs `expo-image-picker`, runtime permissions
  and asset handling. Scoped for a later phase.
- **Permanent vehicle deletion**: intentionally not implemented — archive
  only. A destructive purge, if ever wanted, needs its own design.
- Custom MotorCare app icon / splash / brand assets (currently the Expo
  template defaults).
- `expo-notifications` config plugin options (Android channel, icon, color) —
  set up with Phase 3 reminders.
- Development build (`eas build --profile development`) once sqlite and
  notifications are exercised — requires owner approval per project rules.
- Refresh the active language when the app returns from background on Android
  after the device language changed while suspended (deferred from the Phase 0
  audit corrections).
- Component-level tests (Testing Library) once there is real UI logic. The
  sibling-pressables check on the vehicle card was verified manually on a
  physical Android device during Phase 1 acceptance (tapping "Set active"
  only activates; the card body opens the detail).
- **Stale odometer validation error** (cosmetic, found in Phase 1 physical
  acceptance): on the detail screen the validation message stays visible
  while the user types a valid value; it only clears on a successful submit.
  Candidate fix: clear the error on input change.
- `.expo/` typed routes output is generated on `expo start` — not committed.
- Web target was removed in Phase 0 (see DECISIONS.md); a future web version
  would re-add `react-native-web`, `react-dom` and the `web` config.
- npm audit reports moderate-severity advisories in transitive dev
  dependencies — review before store submission.

## Blockers / environment notes

- Windows-only dev environment: `npm run ios` is unavailable locally; iOS
  verification requires a macOS machine or EAS.
- No native build or store submission was performed in Phase 0 (requires
  explicit owner approval).
