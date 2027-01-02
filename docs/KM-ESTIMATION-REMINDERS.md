# Spec — Usage-rate estimation for km-based reminders

**Status**: proposed, not implemented. Hand-off document — self-contained on
purpose: read this file plus the referenced sources; no other conversation
context is required.

## 1. Problem

Manual and oil reminders can be configured with a kilometre interval
("oil change every 10,000 km"). Today that trigger is **informational only in
practice**: the app is local-first and has no live odometer. It learns the
vehicle's mileage only when the user registers a maintenance record or edits
the vehicle. A km-only reminder therefore fires — if at all — the next time
the user happens to register something, not when the target is reached.

The time dimension suffers none of this: a date arrives by itself. That is
why manufacturer schedules read "10,000 km **or** 12 months, whichever comes
first" — in practice only time is autonomous.

**Interim decision (already settled, do not re-litigate)**: km intervals stay
as they are — visible, informative — and no fake precision is added. This
spec is the proper fix.

## 2. Goal

Estimate the owner's usage rate (km/day) from their own odometer history and
project the calendar date on which a km target will be reached. The projected
date becomes a first-class trigger: km-based reminders fire on their own and
the projection self-corrects with every new reading.

## 3. Available data

- `maintenance_records.performedAt` (ISO datetime) + `.odometerKm` (canonical
  km, nullable) — **the reliable reading pairs**: date and mileage captured
  together. See `src/features/maintenance/types.ts`.
- `vehicles.odometerKm` — latest known mileage, but with **no trustworthy
  per-reading timestamp** (it mutates on edit). Do not use it as a time-anchored
  reading; it is only the "most current mileage" fallback.
- Reminder entries already carry `nextDueKm` / `intervalKm`
  (`src/features/reminders/types.ts`), computed in
  `src/features/reminders/schedule.ts` (`computeVehicleReminders`).

## 4. Proposed algorithm

1. Collect the vehicle's odometer readings: every maintenance record with a
   non-null `odometerKm`, as `(date, km)` pairs, sorted by date. Include the
   vehicle creation odometer if a trustworthy timestamp exists (it does not
   today — adding one is acceptable scope).
2. Rate estimation:
   - With ≥ 2 readings: `rate = (kmLast − kmFirst) / daysBetween`, using a
     bounded window (suggestion: the most recent 3–5 readings, or 12 months,
     whichever covers more readings — exact window is a design detail to
     validate with real data).
   - Reject non-positive rates (a zero/negative rate means stored data is
     wrong, not that the vehicle never moves).
3. Projection: for a target `T` km with current mileage `C` (latest reading):
   `projectedDate = today + (T − C) / rate` days.
   - If `C ≥ T`, the target is already due **now** (same as today).
4. Whichever-first semantics: a reminder with both time and km targets fires
   at `min(timeTargetDate, projectedKmDate)`. A km-only reminder fires at the
   projected date.

## 5. Edge cases — all must have an honest answer, never a crash or a fake date

- **Fewer than 2 usable readings** (new vehicle, records without odometer):
  no estimation possible. The entry stays exactly as today (km target shown,
  no date projected). Consider a subtle list hint: "registra mantenimientos
  con km para activar la estimación".
- **Stale newest reading**: the projection's quality decays as the last
  reading ages. No hard rule proposed — the projection is still the best
  available estimate — but the copy must never read as exact (see §6).
- **Irregular usage** (seasonal vehicle): the rate is an average; error is
  inherent and acceptable. Do not attempt seasonality detection in v1.
- **Odometer corrections** (a reading lower than a previous one — input
  error or unit confusion): drop the offending pair from the window rather
  than producing a negative rate.
- **Unit conversion**: everything canonical km internally; display converts
  per vehicle preference, as the rest of the app does.

## 6. Copy and honesty requirements

- The projection is an estimate and must read like one: "a tu ritmo, hacia
  el 12 mar" / "at your pace, around Mar 12" — never bare dates that imply
  certainty. New i18n keys in both `es` and `en` (files must stay
  key-identical — enforced manually, parity diff must be empty).
- When a km target is reached earlier than projected (user drove more), the
  entry simply turns overdue at the next recompute — no special handling.

## 7. Interaction with the rest of the system

- **Computation**: extend `computeVehicleReminders` (schedule.ts). Keep the
  estimation pure and injectable — pass `today` and the reading pairs in, as
  the existing code already does for `today`. This keeps the entire feature
  unit-testable without a database.
- **Postpone**: unchanged; snoozing suppresses overdue regardless of trigger
  dimension.
- **Push notifications** (Phase 3 per ROADMAP.md): this estimation is what
  makes km-based pushes meaningful. Notifications read the same computed
  entries — no extra integration needed beyond ordering the phases:
  estimation before or alongside notifications.
- **Migration**: none expected — everything derives from existing columns.
  If a creation-odometer timestamp is added (§4.1), it is a nullable
  additive column.

## 8. Non-goals (v1)

- No per-vehicle learning of seasons, no machine learning, no cloud sync.
- No odometer update prompts/nags. If they are ever wanted, they are their
  own product decision.
- No retroactive rewriting of stored data — estimation is read-time only.

## 9. Test plan

- Unit tests for the estimator: rate from 2+ readings, single reading,
  zero/negative rate rejection, correction pairs, window trimming, exact
  day projection math.
- Unit tests in `schedule.test.ts`: km-only reminder fires at projected
  date; whichever-first with time target; already-past target is overdue now;
  no-estimate fallback renders exactly as today.
- Migration test if a column is added (pattern: `src/db/__tests__/`).
- Validation gate before considering done: `npx tsc --noEmit`,
  `npx expo lint` (0 errors), `npx prettier --check .`, `npx jest`,
  `git diff --check`, es/en i18n parity.

## 10. Contextual notes for the implementer

- Mileage targets already surface as `nextDueKm` and render as display
  fallback — the estimation layer adds the projected **date**, it does not
  replace the km display.
- The reference user registers every maintenance with odometer — the feature
  is built for that usage pattern and degrades gracefully otherwise.
