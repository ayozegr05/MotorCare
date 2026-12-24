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

/**
 * Oil-change specific data, stored in `maintenance_oil_details` (1:1 with the
 * record). Kept off the main table so other categories carry no irrelevant
 * columns; a record with no oil data simply has no detail row.
 */
export interface OilDetails {
  /** Oil type / viscosity, e.g. '5W-30'. */
  oilType: string | null;
  /** Oil filter reference. */
  oilFilter: string | null;
  /** Liters used; non-negative when present. */
  liters: number | null;
}

export interface MaintenanceRecord {
  id: number;
  vehicleId: number;
  category: MaintenanceCategory;
  /** Oil-change details; only present for `oil` records that have them. */
  oil: OilDetails | null;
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
  /**
   * Oil-change details for `oil` records; null/undefined means no details.
   * On update, the detail row is replaced with exactly this value — absent or
   * all-null clears any previously stored oil data.
   */
  oil?: OilDetails | null;
}
