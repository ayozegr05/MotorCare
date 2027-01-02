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
  /** Recommended oil type/viscosity (e.g. "10W-40"); null = not configured. */
  oilType: string | null;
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
  oil_type: string | null;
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
    `SELECT vehicle_id, oil_type, oil_change_km, oil_change_days,
            level_check_km, level_check_days, updated_at
     FROM vehicle_oil_maintenance WHERE vehicle_id = ?`,
    [vehicleId],
  );
  if (!row) {
    return null;
  }
  return {
    oilType: row.oil_type,
    oilChangeKm: row.oil_change_km,
    oilChangeDays: row.oil_change_days,
    levelCheckKm: row.level_check_km,
    levelCheckDays: row.level_check_days,
  };
}

/** Maximum quick-pick chips under the oil-type field. */
const MAX_USED_OIL_TYPES = 6;

/**
 * Oil types the user actually uses, most frequent first — vehicle configs and
 * recorded oil changes count equally. Case-insensitive grouping so "10w-40"
 * and "10W-40" are one entry. These feed the quick-pick chips: generic
 * "most common" grades would just be a guess.
 */
export function listUsedOilTypes(db: MaintenanceDatabase): string[] {
  const rows = db.getAllSync<{ oil_type: string }>(
    `SELECT TRIM(oil_type) AS oil_type, COUNT(*) AS uses
     FROM (
       SELECT oil_type FROM vehicle_oil_maintenance
       UNION ALL
       SELECT oil_type FROM maintenance_oil_details
     )
     WHERE oil_type IS NOT NULL AND TRIM(oil_type) != ''
     GROUP BY TRIM(oil_type) COLLATE NOCASE
     ORDER BY uses DESC, oil_type COLLATE NOCASE ASC`,
    [],
  );
  return rows.map((row) => row.oil_type).slice(0, MAX_USED_OIL_TYPES);
}

/** True when at least one interval or the oil type is configured. */
export function hasOilMaintenanceConfig(config: OilMaintenanceConfig): boolean {
  return (
    config.oilType !== null ||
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
  if (!hasOilMaintenanceConfig(config)) {
    db.runSync('DELETE FROM vehicle_oil_maintenance WHERE vehicle_id = ?', [vehicleId]);
    return;
  }
  db.runSync(
    `INSERT INTO vehicle_oil_maintenance (
      vehicle_id, oil_type, oil_change_km, oil_change_days,
      level_check_km, level_check_days, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT (vehicle_id) DO UPDATE SET
      oil_type = excluded.oil_type,
      oil_change_km = excluded.oil_change_km,
      oil_change_days = excluded.oil_change_days,
      level_check_km = excluded.level_check_km,
      level_check_days = excluded.level_check_days,
      updated_at = excluded.updated_at`,
    [
      vehicleId,
      config.oilType,
      config.oilChangeKm,
      config.oilChangeDays,
      config.levelCheckKm,
      config.levelCheckDays,
      now,
    ],
  );
}

/**
 * Snooze state for the two synced kinds — the ONLY reminder-specific state
 * oil/levelCheck carry, since the interval itself is this config. The columns
 * live in the same table but outside `OilMaintenanceConfig` on purpose: the
 * vehicle's oil card rewrites the whole config object when the user edits
 * intervals and must not silently clear an active snooze. Null when no
 * config row exists — without intervals there is no reminder to postpone.
 */
export function getOilReminderFlags(
  db: MaintenanceDatabase,
  vehicleId: number,
): {
  oilPostponedUntil: string | null;
  levelCheckPostponedUntil: string | null;
} | null {
  const row = db.getFirstSync<{
    oil_postponed_until: string | null;
    level_check_postponed_until: string | null;
  }>(
    `SELECT oil_postponed_until, level_check_postponed_until
     FROM vehicle_oil_maintenance WHERE vehicle_id = ?`,
    [vehicleId],
  );
  if (!row) {
    return null;
  }
  return {
    oilPostponedUntil: row.oil_postponed_until,
    levelCheckPostponedUntil: row.level_check_postponed_until,
  };
}

/** Sets or clears a synced reminder's snooze date. No-op without config row. */
export function setSyncedReminderPostponed(
  db: MaintenanceDatabase,
  vehicleId: number,
  kind: 'oil' | 'levelCheck',
  until: string | null,
): void {
  const column = kind === 'oil' ? 'oil_postponed_until' : 'level_check_postponed_until';
  db.runSync(`UPDATE vehicle_oil_maintenance SET ${column} = ? WHERE vehicle_id = ?`, [
    until,
    vehicleId,
  ]);
}

/** Days used internally per month — the UI offers months or days, storage is always days. */
export const DAYS_PER_MONTH = 30;

/** Time unit the user picks per interval: months (common) or exact days. */
export type OilTimeUnit = 'months' | 'days';

/** Raw form values as the user typed them; distance in the vehicle's preferred unit. */
export interface OilIntervalFormValues {
  oilType: string;
  oilChangeKm: string;
  oilChangeTime: string;
  oilChangeUnit: OilTimeUnit;
  levelCheckTime: string;
  levelCheckUnit: OilTimeUnit;
}

export type OilIntervalField = keyof OilIntervalFormValues;

/**
 * Pre-fill values for the intervals form, as strings the user sees. Distance
 * fields convert canonical km into the vehicle's preferred unit with the
 * same rounding rule as the odometer display. Stored days are shown in
 * months when they divide evenly (the common "12 months" case), otherwise
 * in exact days — what was stored is what is shown, never re-interpreted.
 */
export function oilConfigToFormValues(
  config: OilMaintenanceConfig | null,
  distanceUnit: DistanceUnit,
): OilIntervalFormValues {
  const kmText = (km: number | null) =>
    km === null ? '' : convertOdometerText(String(toCanonicalKm(km, 'km')), 'km', distanceUnit);
  const timeField = (days: number | null): { time: string; unit: OilTimeUnit } => {
    if (days === null) {
      return { time: '', unit: 'months' };
    }
    return days % DAYS_PER_MONTH === 0
      ? { time: String(days / DAYS_PER_MONTH), unit: 'months' }
      : { time: String(days), unit: 'days' };
  };
  const oilChange = timeField(config?.oilChangeDays ?? null);
  const levelCheck = timeField(config?.levelCheckDays ?? null);
  return {
    oilType: config?.oilType ?? '',
    oilChangeKm: kmText(config?.oilChangeKm ?? null),
    oilChangeTime: oilChange.time,
    oilChangeUnit: oilChange.unit,
    levelCheckTime: levelCheck.time,
    levelCheckUnit: levelCheck.unit,
  };
}

/**
 * Switches a time interval between months and days, converting the entered
 * value when it survives the switch (months→days ×30 is always exact;
 * days→months only when divisible — otherwise the text stays and the integer
 * validation message guides the fix).
 */
export function changeOilTimeUnit(
  values: OilIntervalFormValues,
  which: 'oilChange' | 'levelCheck',
  unit: OilTimeUnit,
): OilIntervalFormValues {
  const timeField = which === 'oilChange' ? 'oilChangeTime' : 'levelCheckTime';
  const unitField = which === 'oilChange' ? 'oilChangeUnit' : 'levelCheckUnit';
  const parsed = parseUserNumber(values[timeField].trim());
  let time = values[timeField];
  if (Number.isFinite(parsed) && parsed > 0) {
    if (unit === 'days') {
      time = String(parsed * DAYS_PER_MONTH);
    } else if (parsed % DAYS_PER_MONTH === 0) {
      time = String(parsed / DAYS_PER_MONTH);
    }
  }
  return { ...values, [unitField]: unit, [timeField]: time };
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

/** Parses one optional time field: empty → null; otherwise a positive whole number. */
function parseOptionalPositiveInt(text: string): number | null | 'invalid' {
  const parsed = parseOptionalPositive(text);
  return parsed !== 'invalid' && parsed !== null && !Number.isInteger(parsed) ? 'invalid' : parsed;
}

/**
 * Validates the interval fields. Empty is allowed (not configured); entered
 * values must be positive, and time intervals (months or days) must be whole.
 * Distance converts to canonical kilometres through the vehicle's unit;
 * months are stored as days (×30). `levelCheckKm` is not user-configurable —
 * km-based level checks need a live odometer the app does not have, so the
 * column keeps legacy data but new saves always write null.
 */
export function validateOilIntervals(
  values: OilIntervalFormValues,
  distanceUnit: DistanceUnit,
): OilIntervalValidation {
  const errors: Partial<Record<OilIntervalField, 'invalidInterval'>> = {};

  const parsedKm = parseOptionalPositive(values.oilChangeKm);
  if (parsedKm === 'invalid') {
    errors.oilChangeKm = 'invalidInterval';
  }

  const timeFields = [
    ['oilChangeTime', values.oilChangeTime, values.oilChangeUnit],
    ['levelCheckTime', values.levelCheckTime, values.levelCheckUnit],
  ] as const;

  const parsedDays: Record<string, number | null> = {};
  for (const [field, text, unit] of timeFields) {
    const parsed = parseOptionalPositiveInt(text);
    if (parsed === 'invalid') {
      errors[field] = 'invalidInterval';
    } else {
      parsedDays[field] =
        parsed === null ? null : unit === 'months' ? parsed * DAYS_PER_MONTH : parsed;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      oilType: values.oilType.trim() || null,
      oilChangeKm:
        parsedKm === null || parsedKm === 'invalid' ? null : toCanonicalKm(parsedKm, distanceUnit),
      oilChangeDays: parsedDays.oilChangeTime,
      levelCheckKm: null,
      levelCheckDays: parsedDays.levelCheckTime,
    },
  };
}
