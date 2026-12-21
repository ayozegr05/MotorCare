/**
 * Vehicle domain types.
 *
 * Canonical storage: odometer always in kilometres (`odometerKm`, REAL to keep
 * sub-kilometre precision from mi→km conversion), timestamps as ISO-8601 UTC
 * strings. `preferredDistanceUnit` only controls display/input.
 */

export const VEHICLE_TYPES = ['car', 'motorcycle'] as const;
export type VehicleType = (typeof VEHICLE_TYPES)[number];

export const FUEL_TYPES = ['petrol', 'diesel', 'hybrid', 'electric', 'other', 'unknown'] as const;
export type FuelType = (typeof FUEL_TYPES)[number];

export const DISTANCE_UNITS = ['km', 'mi'] as const;
export type DistanceUnit = (typeof DISTANCE_UNITS)[number];

export interface Vehicle {
  id: number;
  vehicleType: VehicleType;
  make: string;
  model: string;
  year: number;
  engine: string;
  fuelType: FuelType;
  /** Canonical odometer in kilometres. */
  odometerKm: number;
  preferredDistanceUnit: DistanceUnit;
  photoUri: string | null;
  notes: string | null;
  /** ISO-8601 UTC. */
  createdAt: string;
  /** ISO-8601 UTC. */
  updatedAt: string;
  /** ISO-8601 UTC, null while the vehicle is active. */
  archivedAt: string | null;
}

/** Canonical, validated vehicle data ready for persistence. */
export interface NewVehicle {
  vehicleType: VehicleType;
  make: string;
  model: string;
  year: number;
  engine: string;
  fuelType: FuelType;
  odometerKm: number;
  preferredDistanceUnit: DistanceUnit;
  photoUri: string | null;
  notes: string | null;
}
