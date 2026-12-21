# MotorCare — Roadmap

Each phase is a shippable increment. Phases are sequential; scope inside a
phase may be refined when it starts. See [DECISIONS.md](DECISIONS.md) for
choices already made and [follow-ups.md](follow-ups.md) for open questions.

## Phase 0 — Product definition and technical foundation ✅

- Expo + React Native + TypeScript (strict) scaffold with Expo Router.
- Local-first architecture: expo-sqlite with a versioned migration runner.
- i18n foundation: English + Spanish resources, device-language fallback,
  persisted user preference, locale-aware formatting helpers.
- Tooling: ESLint, Prettier, Jest, GitHub Actions CI.
- Product documentation set (this file, PRODUCT, ARCHITECTURE, DECISIONS).

## Phase 1 — Vehicle garage ✅

- Vehicle create/read/update/archive for cars and motorcycles.
- Vehicle attributes: type, make, model, year, engine, fuel type, current
  odometer, preferred distance unit, notes, nullable `photo_uri`.
- Soft delete via `archived_at` — historical data is preserved.
- Persisted active-vehicle selection (AsyncStorage), self-healing when the
  active vehicle is archived or removed.
- Odometer update flow; canonical kilometre storage with mi↔km conversion.
- Deferred: photo picker (field exists, nullable — see follow-ups.md).

## Phase 1.5 — Visual design system

- Official visual contract in [DESIGN.md](DESIGN.md): palette, typography,
  component patterns and approved layouts for garage, detail and forms.
- Follow-up implementation PRs restyle the existing Phase 1 UI against that
  spec — tokens/components, not new features.

### Planned PRs

#### PR 3 — Visual design specification

- Documentation only.
- Create the visual contract in DESIGN.md.
- No production code.

#### PR 4 — Shared visual tokens and primitives

- Implement colors, typography, spacing, radii, elevation and shared
  primitives.
- No feature behavior or navigation changes.

#### PR 5 — Garage visual implementation

- Restyle the garage, vehicle cards, active badge, empty, loading and error
  states.
- Preserve the sibling pressable behavior.

#### PR 6 — Vehicle detail and forms

- Restyle detail, create and edit screens, form fields, validation, save
  feedback and archive dialog.
- Preserve existing vehicle and odometer behavior.

#### PR 7 — Navigation, feedback and accessibility polish

- Finalize navigation presentation, loading/error/success feedback,
  accessibility and bilingual layout validation.

Each PR must be independently testable and reviewed by Codex before
owner-controlled merge.

## Phase 2 — Oil monitoring

- Oil-level checks (date, odometer, observed level, notes).
- Top-up records (quantity, product, price, provider).
- Oil-change records (oil product/viscosity/quantity/price/provider, filter
  replaced + filter details, labor cost).
- Estimated consumption per 1,000 km derived from checks and top-ups.
- Observations for possible leaks / abnormal consumption.

## Phase 3 — Maintenance reminders

- Reminder rules per vehicle: by date, by mileage, or whichever comes first.
- Local notifications via expo-notifications (incl. permissions flow and
  Android notification channel/icon config plugin setup).
- Next-service projection from oil-change history.

## Phase 4 — Parts and maintenance catalog

- Maintenance templates (user-configured, manufacturer-informed).
- Replacement parts registry with suppliers.
- Labor cost tracking.

## Phase 5 — Tires

- Tire purchase, mounting and removal history.
- Tire price and provider per purchase.

## Phase 6 — Purchases and suppliers

- Supplier/store records (physical and online).
- Product references, URLs, warranty info.
- Shipping cost and real total cost per purchase.
- Price history by provider; cheapest-provider and saving comparisons.

## Phase 7 — Expenses and ownership cost

- Expense categories across all records.
- Cost-per-vehicle and ownership-cost reporting.

## Phase 8 — Backup and data portability

- Export/import of the full local database (backup file).
- Restore validation and migration compatibility across app versions.

## Phase 9 — Quality and portfolio polish

- Accessibility pass, UI polish, custom app icon/splash branding.
- Expanded test coverage, performance review.
- Store-readiness evaluation.

## Future possibilities

Not scheduled; documented so architecture does not preclude them:

- Cloud synchronization.
- User accounts.
- OCR for invoices.
- Barcode / part-number scanning.
- Online price comparison.
- Android widget.
- Web version.
- Workshop integration.
