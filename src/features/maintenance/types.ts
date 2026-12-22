/**
 * Maintenance record domain types.
 *
 * Canonical storage: `performedAt` and audit timestamps as ISO-8601 UTC
 * strings, `odometerKm` always in kilometres (nullable for entries without
 * mileage, e.g. a wiper swap), `cost` as a non-negative number in the
 * user's currency (nullable when unknown or free).
 */

export const MAINTENANCE_CATEGORIES = [
  'oil',
  'brakes',
  'tires',
  'parts',
  'inspection',
  'other',
] as const;
export type MaintenanceCategory = (typeof MAINTENANCE_CATEGORIES)[number];

export interface MaintenanceRecord {
  id: number;
  vehicleId: number;
  category: MaintenanceCategory;
  /** ISO-8601 UTC — when the maintenance was performed. */
  performedAt: string;
  /** Canonical odometer in kilometres, null when not tracked. */
  odometerKm: number | null;
  /** Non-negative cost, null when unknown. */
  cost: number | null;
  /** Workshop / provider name. */
  provider: string | null;
  notes: string | null;
  /** ISO-8601 UTC. */
  createdAt: string;
  /** ISO-8601 UTC. */
  updatedAt: string;
}

/** Canonical, validated maintenance data ready for persistence. */
export interface NewMaintenanceRecord {
  vehicleId: number;
  category: MaintenanceCategory;
  performedAt: string;
  odometerKm: number | null;
  cost: number | null;
  provider: string | null;
  notes: string | null;
}
