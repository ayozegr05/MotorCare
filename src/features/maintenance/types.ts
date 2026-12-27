/**
 * Maintenance record domain types.
 *
 * Canonical storage: `performedAt` and audit timestamps as ISO-8601 UTC
 * strings, `odometerKm` always in kilometres (nullable for entries without
 * mileage, e.g. a wiper swap), `cost` as a non-negative number in the
 * user's currency (nullable when unknown or free).
 */

/**
 * Selectable categories for new records. `other` was removed from the
 * product enum — everything is either a part, a workshop repair or one of the
 * mechanical systems — but the stored union keeps it so legacy rows still
 * type-check and render (the DB CHECK constraint predates this decision and
 * is append-only).
 */
export const MAINTENANCE_CATEGORIES = ['oil', 'brakes', 'tires', 'parts', 'inspection'] as const;
export type MaintenanceCategory = (typeof MAINTENANCE_CATEGORIES)[number] | 'other';

/**
 * Oil-change specific data, stored in `maintenance_oil_details` (1:1 with the
 * record). Kept off the main table so other categories carry no irrelevant
 * columns; a record with no oil data simply has no detail row.
 */
export interface OilDetails {
  /** Oil type / viscosity, e.g. '5W-30'. */
  oilType: string | null;
  /**
   * Legacy oil filter reference (free text, e.g. 'Bosch P7157'). The form no
   * longer collects it — concrete parts are tracked as `parts` records — but
   * stored values are preserved verbatim and kept out of the UI.
   */
  oilFilter: string | null;
  /**
   * Whether this change included the oil filter. Nullable: NULL means the
   * record predates the column or was never answered; an explicit false means
   * the user unchecked the box, not "unknown".
   */
  oilFilterIncluded: boolean | null;
  /** Liters used; non-negative when present. */
  liters: number | null;
}

/**
 * Display rule for "filter included": the explicit flag wins, and a legacy
 * record that predates the column counts as included when it still carries a
 * filter reference. An explicit stored `false` is never shown as included.
 */
export function oilFilterIncluded(oil: OilDetails | null | undefined): boolean {
  if (!oil) {
    return false;
  }
  if (oil.oilFilterIncluded !== null) {
    return oil.oilFilterIncluded;
  }
  return oil.oilFilter !== null && oil.oilFilter !== '';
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
  /**
   * Whether a workshop performed the work (`parts` records only — null means
   * not recorded, e.g. rows that predate the column).
   */
  atWorkshop: boolean | null;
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
  /** Workshop flag for `parts` records; null/absent for everything else. */
  atWorkshop?: boolean | null;
  notes: string | null;
  /**
   * Oil-change details for `oil` records; null/undefined means no details.
   * On update, the detail row is replaced with exactly this value — absent or
   * all-null clears any previously stored oil data.
   */
  oil?: OilDetails | null;
}
