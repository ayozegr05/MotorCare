/**
 * Vehicle input validation.
 *
 * `validateVehicleInput` takes raw form values (strings, exactly as the user
 * typed them) and returns canonical `NewVehicle` data with the odometer
 * already converted to kilometres. Field errors are symbolic keys the UI maps
 * to translated messages.
 */

import { distanceToKm } from '@/features/vehicles/units';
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

function isMember<T extends readonly string[]>(value: string, allowed: T): value is T[number] {
  return (allowed as readonly string[]).includes(value);
}

function normalizeOptional(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * Parses a number the user typed, tolerating a decimal comma. Returns NaN for
 * empty input — `Number('')` would silently coerce to 0.
 */
export function parseUserNumber(raw: string): number {
  const normalized = raw.trim().replace(/\s/g, '').replace(',', '.');
  return normalized === '' ? NaN : Number(normalized);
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
      odometerKm: distanceToKm(odometer, values.preferredDistanceUnit as DistanceUnit),
      preferredDistanceUnit: values.preferredDistanceUnit as DistanceUnit,
      photoUri: normalizeOptional(values.photoUri),
      notes: normalizeOptional(values.notes),
    },
  };
}
