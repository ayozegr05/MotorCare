/**
 * Vehicle input validation.
 *
 * `validateVehicleInput` takes raw form values (strings, exactly as the user
 * typed them) and returns canonical `NewVehicle` data with the odometer
 * already converted to kilometres. Field errors are symbolic keys the UI maps
 * to translated messages.
 */

import { toCanonicalKm, parseUserNumber } from '@/features/vehicles/units';
import {
  DISTANCE_UNITS,
  FUEL_TYPES,
  VEHICLE_TYPES,
  type DistanceUnit,
  type FuelType,
  type NewVehicle,
  type VehicleType,
} from '@/features/vehicles/types';

/** Oldest plausible vehicle year (Benz Patent-Motorwagen, 1886). */
export const MIN_VEHICLE_YEAR = 1886;

export interface VehicleFormValues {
  vehicleType: string;
  make: string;
  model: string;
  year: string;
  engine: string;
  fuelType: string;
  /** Odometer as typed by the user, expressed in `preferredDistanceUnit`. */
  odometer: string;
  preferredDistanceUnit: string;
  photoUri?: string | null;
  notes?: string | null;
}

export type VehicleFieldError =
  | 'required'
  | 'invalidVehicleType'
  | 'invalidFuelType'
  | 'invalidDistanceUnit'
  | 'invalidYear'
  | 'invalidOdometer';

export type VehicleField = keyof Omit<VehicleFormValues, 'photoUri' | 'notes'>;

export type VehicleValidation =
  | { success: true; data: NewVehicle }
  | { success: false; errors: Partial<Record<VehicleField, VehicleFieldError>> };

/**
 * How the odometer should resolve to canonical kilometres at submit time.
 *
 * The edit form pre-fills the odometer rounded for display, so a save that
 * never touched the field must not rewrite the stored canonical value through
 * that rounding. `edited` is true only when the user manually typed into the
 * odometer field — a unit-only switch leaves it false.
 */
export interface OdometerResolutionOptions {
  /** Canonical kilometres already stored for the vehicle being edited. */
  originalOdometerKm?: number | null;
  /** True only when the user manually edited the odometer text field. */
  edited: boolean;
}

/**
 * Preserves the stored canonical odometer when the user did not manually edit
 * the field (editing notes only, switching the preferred unit only, …). When
 * the field was edited — or no canonical value exists (create flow) — the
 * validated value is kept.
 */
export function resolveVehicleOdometer(
  data: NewVehicle,
  { originalOdometerKm, edited }: OdometerResolutionOptions,
): NewVehicle {
  if (!edited && Number.isFinite(originalOdometerKm)) {
    return { ...data, odometerKm: originalOdometerKm as number };
  }
  return data;
}

export type VehicleSubmitResult =
  | { ok: true }
  | { ok: false; fieldErrors: Partial<Record<VehicleField, VehicleFieldError>> }
  | { ok: false; submitError: true };

/**
 * Validates the form, resolves the canonical odometer and runs the caller's
 * persistence step. Persistence failures are caught, logged and reported as
 * `submitError` so the screen can show a translated message, keep every field
 * the user typed and stay open for a retry — without leaking raw errors.
 */
export async function submitVehicleForm(
  values: VehicleFormValues,
  persist: (vehicle: NewVehicle) => void | Promise<void>,
  odometer: OdometerResolutionOptions = { edited: true },
): Promise<VehicleSubmitResult> {
  const validation = validateVehicleInput(values);
  if (!validation.success) {
    return { ok: false, fieldErrors: validation.errors };
  }
  try {
    await persist(resolveVehicleOdometer(validation.data, odometer));
    return { ok: true };
  } catch (error) {
    console.error('Vehicle save failed', error);
    return { ok: false, submitError: true };
  }
}

function isMember<T extends readonly string[]>(value: string, allowed: T): value is T[number] {
  return (allowed as readonly string[]).includes(value);
}

function normalizeOptional(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

export function validateVehicleInput(
  values: VehicleFormValues,
  maxYear: number = new Date().getFullYear() + 1,
): VehicleValidation {
  const errors: Partial<Record<VehicleField, VehicleFieldError>> = {};

  if (!isMember(values.vehicleType, VEHICLE_TYPES)) {
    errors.vehicleType = 'invalidVehicleType';
  }
  if (!values.make.trim()) {
    errors.make = 'required';
  }
  if (!values.model.trim()) {
    errors.model = 'required';
  }
  if (!isMember(values.fuelType, FUEL_TYPES)) {
    errors.fuelType = 'invalidFuelType';
  }
  if (!values.engine.trim()) {
    errors.engine = 'required';
  }
  if (!isMember(values.preferredDistanceUnit, DISTANCE_UNITS)) {
    errors.preferredDistanceUnit = 'invalidDistanceUnit';
  }

  const year = Number(values.year.trim());
  if (!Number.isInteger(year) || year < MIN_VEHICLE_YEAR || year > maxYear) {
    errors.year = 'invalidYear';
  }

  const odometer = parseUserNumber(values.odometer);
  if (!Number.isFinite(odometer) || odometer < 0) {
    errors.odometer = 'invalidOdometer';
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      vehicleType: values.vehicleType as VehicleType,
      make: values.make.trim(),
      model: values.model.trim(),
      year,
      engine: values.engine.trim(),
      fuelType: values.fuelType as FuelType,
      odometerKm: toCanonicalKm(odometer, values.preferredDistanceUnit as DistanceUnit),
      preferredDistanceUnit: values.preferredDistanceUnit as DistanceUnit,
      photoUri: normalizeOptional(values.photoUri),
      notes: normalizeOptional(values.notes),
    },
  };
}
