/**
 * Per-vehicle oil maintenance intervals — persistence and input validation.
 *
 * Stored 1:1 in `vehicle_oil_maintenance` keyed by `vehicle_id` (cascade with
 * the vehicle). All four interval values are independently nullable: a null
 * means "not configured" and never produces a schedule entry. Distance
 * intervals are stored canonically in kilometres, like the odometer.
 *
 * Repository functions take the database handle explicitly so they are
 * unit-testable with a fake. All values are bound parameters.
 */

import type { MaintenanceDatabase } from '@/features/maintenance/repository';
import { convertOdometerText, parseUserNumber, toCanonicalKm } from '@/features/vehicles/units';
import type { DistanceUnit } from '@/features/vehicles/types';

export interface OilMaintenanceConfig {
  /** Canonical kilometres between oil changes; null = not configured. */
  oilChangeKm: number | null;
  /** Days between oil changes; null = not configured. */
  oilChangeDays: number | null;
  /** Canonical kilometres between oil level checks; null = not configured. */
  levelCheckKm: number | null;
  /** Days between oil level checks; null = not configured. */
  levelCheckDays: number | null;
}

interface OilMaintenanceRow {
  vehicle_id: number;
  oil_change_km: number | null;
  oil_change_days: number | null;
  level_check_km: number | null;
  level_check_days: number | null;
  updated_at: string;
}

/** The vehicle's interval config; null when no row exists. */
export function getOilMaintenanceConfig(
  db: MaintenanceDatabase,
  vehicleId: number,
): OilMaintenanceConfig | null {
  const row = db.getFirstSync<OilMaintenanceRow>(
    `SELECT vehicle_id, oil_change_km, oil_change_days,
            level_check_km, level_check_days, updated_at
     FROM vehicle_oil_maintenance WHERE vehicle_id = ?`,
    [vehicleId],
  );
  if (!row) {
    return null;
  }
  return {
    oilChangeKm: row.oil_change_km,
    oilChangeDays: row.oil_change_days,
    levelCheckKm: row.level_check_km,
    levelCheckDays: row.level_check_days,
  };
}

function hasAnyInterval(config: OilMaintenanceConfig): boolean {
  return (
    config.oilChangeKm !== null ||
    config.oilChangeDays !== null ||
    config.levelCheckKm !== null ||
    config.levelCheckDays !== null
  );
}

/**
 * Replaces the vehicle's interval config. An all-null config deletes the row
 * instead of storing a meaningless all-null record — "no row" and "nothing
 * configured" stay the same honest state.
 */
export function saveOilMaintenanceConfig(
  db: MaintenanceDatabase,
  vehicleId: number,
  config: OilMaintenanceConfig,
  now: string = new Date().toISOString(),
): void {
  if (!hasAnyInterval(config)) {
    db.runSync('DELETE FROM vehicle_oil_maintenance WHERE vehicle_id = ?', [vehicleId]);
    return;
  }
  db.runSync(
    `INSERT INTO vehicle_oil_maintenance (
      vehicle_id, oil_change_km, oil_change_days,
      level_check_km, level_check_days, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT (vehicle_id) DO UPDATE SET
      oil_change_km = excluded.oil_change_km,
      oil_change_days = excluded.oil_change_days,
      level_check_km = excluded.level_check_km,
      level_check_days = excluded.level_check_days,
      updated_at = excluded.updated_at`,
    [
      vehicleId,
      config.oilChangeKm,
      config.oilChangeDays,
      config.levelCheckKm,
      config.levelCheckDays,
      now,
    ],
  );
}

/** Raw form values as the user typed them; distance fields in the vehicle's preferred unit. */
export interface OilIntervalFormValues {
  oilChangeKm: string;
  oilChangeDays: string;
  levelCheckKm: string;
  levelCheckDays: string;
}

export type OilIntervalField = keyof OilIntervalFormValues;

/**
 * Pre-fill values for the intervals form, as strings the user sees. Distance
 * fields convert canonical km into the vehicle's preferred unit with the
 * same rounding rule as the odometer display.
 */
export function oilConfigToFormValues(
  config: OilMaintenanceConfig | null,
  distanceUnit: DistanceUnit,
): OilIntervalFormValues {
  const kmText = (km: number | null) =>
    km === null ? '' : convertOdometerText(String(toCanonicalKm(km, 'km')), 'km', distanceUnit);
  const dayText = (days: number | null) => (days === null ? '' : String(days));
  return {
    oilChangeKm: kmText(config?.oilChangeKm ?? null),
    oilChangeDays: dayText(config?.oilChangeDays ?? null),
    levelCheckKm: kmText(config?.levelCheckKm ?? null),
    levelCheckDays: dayText(config?.levelCheckDays ?? null),
  };
}

export type OilIntervalValidation =
  | { success: true; data: OilMaintenanceConfig }
  | { success: false; errors: Partial<Record<OilIntervalField, 'invalidInterval'>> };

/** Parses one optional field: empty → null; otherwise must be a positive number. */
function parseOptionalPositive(text: string): number | null | 'invalid' {
  const trimmed = text.trim();
  if (!trimmed) {
    return null;
  }
  const parsed = parseUserNumber(trimmed);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 'invalid';
}

/**
 * Validates the four interval fields. Empty is allowed (not configured);
 * entered values must be positive — days must additionally be whole days.
 * Distance fields convert to canonical kilometres through the vehicle's unit.
 */
export function validateOilIntervals(
  values: OilIntervalFormValues,
  distanceUnit: DistanceUnit,
): OilIntervalValidation {
  const errors: Partial<Record<OilIntervalField, 'invalidInterval'>> = {};

  const kmFields = [
    ['oilChangeKm', values.oilChangeKm],
    ['levelCheckKm', values.levelCheckKm],
  ] as const;
  const dayFields = [
    ['oilChangeDays', values.oilChangeDays],
    ['levelCheckDays', values.levelCheckDays],
  ] as const;

  const parsedKm: Record<string, number | null> = {};
  for (const [field, text] of kmFields) {
    const parsed = parseOptionalPositive(text);
    if (parsed === 'invalid') {
      errors[field] = 'invalidInterval';
    } else {
      parsedKm[field] = parsed;
    }
  }

  const parsedDays: Record<string, number | null> = {};
  for (const [field, text] of dayFields) {
    const parsed = parseOptionalPositive(text);
    if (parsed === 'invalid' || (parsed !== null && !Number.isInteger(parsed))) {
      errors[field] = 'invalidInterval';
    } else {
      parsedDays[field] = parsed;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      oilChangeKm:
        parsedKm.oilChangeKm === null ? null : toCanonicalKm(parsedKm.oilChangeKm, distanceUnit),
      oilChangeDays: parsedDays.oilChangeDays,
      levelCheckKm:
        parsedKm.levelCheckKm === null ? null : toCanonicalKm(parsedKm.levelCheckKm, distanceUnit),
      levelCheckDays: parsedDays.levelCheckDays,
    },
  };
}
