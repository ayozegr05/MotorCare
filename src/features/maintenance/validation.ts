/**
 * Maintenance form validation.
 *
 * `validateMaintenanceInput` takes raw form values (strings, exactly as the
 * user typed them) and returns canonical `NewMaintenanceRecord` data. Field
 * errors are symbolic keys the UI maps to translated messages.
 *
 * Canonical storage rules: `performedAt` is stored as an ISO-8601 date
 * (`YYYY-MM-DD`, no time component — a maintenance happens on a day, not an
 * instant), `odometerKm` in kilometres converted from the vehicle's
 * preferred input unit, `cost` as a non-negative number.
 */

import { MAINTENANCE_CATEGORIES, type NewMaintenanceRecord } from '@/features/maintenance/types';
import type { DistanceUnit } from '@/features/vehicles/types';
import { distanceToKm, parseUserNumber } from '@/features/vehicles/units';

export interface MaintenanceFormValues {
  category: string;
  /** Date as typed by the user, expected `YYYY-MM-DD`. */
  performedAt: string;
  /** Odometer as typed, expressed in the vehicle's preferred distance unit. */
  odometer: string;
  cost: string;
  provider: string;
  notes: string;
}

export type MaintenanceField = keyof MaintenanceFormValues;

export type MaintenanceFieldError =
  'required' | 'invalidCategory' | 'invalidDate' | 'invalidOdometer' | 'invalidCost';

export type MaintenanceValidation =
  | { success: true; data: NewMaintenanceRecord }
  | { success: false; errors: Partial<Record<MaintenanceField, MaintenanceFieldError>> };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Strict calendar check for `YYYY-MM-DD`: the components must survive a
 * UTC round-trip so rollovers like 2026-02-30 are rejected.
 */
export function isValidISODate(text: string): boolean {
  const match = ISO_DATE.exec(text.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function isMember<T extends readonly string[]>(value: string, allowed: T): value is T[number] {
  return (allowed as readonly string[]).includes(value);
}

function normalizeOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function validateMaintenanceInput(
  values: MaintenanceFormValues,
  vehicleId: number,
  distanceUnit: DistanceUnit,
): MaintenanceValidation {
  const errors: Partial<Record<MaintenanceField, MaintenanceFieldError>> = {};

  if (!isMember(values.category, MAINTENANCE_CATEGORIES)) {
    errors.category = 'invalidCategory';
  }

  const performedAt = values.performedAt.trim();
  if (!performedAt) {
    errors.performedAt = 'required';
  } else if (!isValidISODate(performedAt)) {
    errors.performedAt = 'invalidDate';
  }

  const odometerText = values.odometer.trim();
  let odometerKm: number | null = null;
  if (odometerText) {
    const parsed = parseUserNumber(odometerText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.odometer = 'invalidOdometer';
    } else {
      odometerKm = distanceToKm(parsed, distanceUnit);
    }
  }

  const costText = values.cost.trim();
  let cost: number | null = null;
  if (costText) {
    const parsed = parseUserNumber(costText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.cost = 'invalidCost';
    } else {
      cost = parsed;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      vehicleId,
      category: values.category as NewMaintenanceRecord['category'],
      performedAt,
      odometerKm,
      cost,
      provider: normalizeOptional(values.provider),
      notes: normalizeOptional(values.notes),
    },
  };
}

export type MaintenanceSubmitResult =
  | { ok: true }
  | { ok: false; fieldErrors: Partial<Record<MaintenanceField, MaintenanceFieldError>> }
  | { ok: false; submitError: true };

/**
 * Validates the form and runs the caller's persistence step. Persistence
 * failures are caught, logged and reported as `submitError` so the screen
 * can show a translated message, keep every field the user typed and stay
 * open for a retry — without leaking raw errors.
 */
export async function submitMaintenanceForm(
  values: MaintenanceFormValues,
  vehicleId: number,
  distanceUnit: DistanceUnit,
  persist: (record: NewMaintenanceRecord) => void | Promise<void>,
): Promise<MaintenanceSubmitResult> {
  const validation = validateMaintenanceInput(values, vehicleId, distanceUnit);
  if (!validation.success) {
    return { ok: false, fieldErrors: validation.errors };
  }
  try {
    await persist(validation.data);
    return { ok: true };
  } catch (error) {
    console.error('Maintenance record save failed', error);
    return { ok: false, submitError: true };
  }
}
