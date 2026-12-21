# MotorCare — Product Definition

## Vision

MotorCare is a personal, local-first vehicle care app. Its central purpose is
**engine oil awareness**: knowing the oil level, recording top-ups, spotting
abnormal consumption or possible leaks early, and never missing an oil change.

Everything else — other maintenance, parts, tires, purchases, costs — builds on
top of that core.

## Principles

- **Local-first.** All data lives on the device (SQLite). No account, no
  backend, no cloud dependency. Backup/restore is a later phase.
- **Multi-vehicle, generic model.** Cars and motorcycles share one vehicle
  model with type-specific attributes. Nothing about a specific real vehicle is
  hardcoded into business logic.
- **Bilingual from day one.** Spanish and English; user-selectable with device
  fallback. Dates, numbers, currency and units are formatted per locale.
- **Honest intervals.** Maintenance intervals are user-configured per vehicle
  (typically manufacturer-informed). The app never presents generic intervals
  as universal safety recommendations.

## Feature priorities

1. Oil-level monitoring (periodic dipstick checks).
2. Oil top-up history.
3. Oil consumption tracking (estimated L/1000 km between checks).
4. Possible leak / abnormal-consumption observations.
5. Oil-change and filter history.
6. Reminders (date, mileage, or whichever comes first).
7. Other maintenance, parts, tires and costs.

Mileage is an important supporting input — it drives consumption estimates and
mileage-based reminders — but it is not the value proposition.

## Oil domain (core)

The oil domain must eventually capture:

- **Oil changes**: date, odometer, oil brand + product, viscosity/type
  (e.g. 5W-30), quantity used, oil price, oil provider, whether the oil filter
  was replaced, filter brand + product, filter price, filter provider, labor
  cost, next recommended service (date and/or mileage), notes.
- **Oil-level checks**: date, odometer, observed level (e.g. min / ok / max or
  measured position), notes.
- **Top-ups**: date, odometer, quantity added, product used, price, provider,
  observations.
- **Observations**: free notes flagging possible leaks or abnormal consumption.
- **Derived metric**: estimated consumption per 1,000 km computed from checks
  and top-ups between oil changes.

## Purchases and providers

Every product (oil, filters, parts, tires) records where it was bought so the
app can compare historical prices:

- Supplier/store (physical or online).
- Product reference, product URL.
- Purchase date, unit price, quantity, shipping cost, total cost.
- Warranty information, notes.

Later reporting should show: last price paid, cheapest recorded provider,
historical price by provider, real total cost including shipping, and possible
savings vs. previous purchases.

## Future scope (not yet scheduled)

Cloud synchronization, user accounts, OCR for invoices, barcode / part-number
scanning, online price comparison, Android widget, web version, workshop
integration. See [ROADMAP.md](ROADMAP.md#future-possibilities).

## Reference vehicle

The first real vehicle used to validate the model: SEAT Ibiza 6K, 1.4 petrol,
1996, ~275,370 km. This vehicle is **data, not code** — the model must remain
generic for any car or motorcycle.
