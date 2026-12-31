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
 * Where the work was performed — shared by every category. `'own'` = DIY,
 * `'workshop'` = a shop did it, `'unknown'` = never stated. Taller is a
 * view over this field, not a category: a record done at a workshop shows
 * under Taller AND under its own category tab — one physical row, two
 * filters, no duplication.
 */
export const SERVICE_LOCATIONS = ['own', 'workshop', 'unknown'] as const;
export type ServiceLocation = (typeof SERVICE_LOCATIONS)[number];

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

/**
 * Brake-work kinds offered by the "Qué se hizo" multi-select. The array is
 * also the canonical ordering: stored lists and summaries always follow it.
 */
export const BRAKE_WORKS = ['pads', 'discs', 'fluid', 'shoes', 'other'] as const;
export type BrakeWork = (typeof BRAKE_WORKS)[number];

/**
 * Axle choices for brake work — single select. `null` (no stored value)
 * means "No indicado": the explicit choice and an unanswered legacy record
 * collapse to the same meaning.
 */
export const BRAKE_AXLES = ['front', 'rear', 'both'] as const;
export type BrakeAxle = (typeof BRAKE_AXLES)[number];

/**
 * Brake-job specific data, stored in `maintenance_brake_details` (1:1 with
 * the record), mirroring {@link OilDetails}: a brakes record with no data
 * simply has no detail row.
 */
export interface BrakeDetails {
  /**
   * Work performed, in canonical {@link BRAKE_WORKS} order. Persisted as a
   * comma-separated key list; an empty array means "not recorded" and never
   * writes a detail row by itself.
   */
  work: BrakeWork[];
  /** Axle the work applied to; null = "No indicado". */
  axle: BrakeAxle | null;
}

/**
 * i18n key for a brakes record's summary title: a single work item names the
 * job ("Cambio de pastillas"), several or none fall back to the generic
 * "Mantenimiento de frenos". Keys live under `maintenance.brakeTitles.*`.
 */
export function brakeRecordTitleKey(work: BrakeWork[] | null | undefined): string {
  return work && work.length === 1
    ? `maintenance.brakeTitles.${work[0]}`
    : 'maintenance.brakeRecordGeneric';
}

/**
 * Tire-job kinds offered by the "Qué se hizo" multi-select. Canonical
 * ordering for stored lists and summaries, same contract as BRAKE_WORKS.
 */
export const TIRE_WORKS = ['change', 'repair', 'rotation', 'alignment', 'balancing'] as const;
export type TireWork = (typeof TIRE_WORKS)[number];

/** Wheel positions for the car diagram multi-select, in display order. */
export const TIRE_POSITIONS = ['frontLeft', 'frontRight', 'rearLeft', 'rearRight'] as const;
export type TirePosition = (typeof TIRE_POSITIONS)[number];

/**
 * Tire-job specific data, stored in `maintenance_tire_details` (1:1 with
 * the record), mirroring {@link OilDetails}/{@link BrakeDetails}.
 */
export interface TireDetails {
  /** Work performed, in canonical {@link TIRE_WORKS} order. */
  work: TireWork[];
  /**
   * Wheels the job applied to, in canonical {@link TIRE_POSITIONS} order;
   * empty = not recorded.
   */
  positions: TirePosition[];
  /** Free-text tire brand/model, e.g. "Michelin Primacy 4". */
  brand: string | null;
  /** Free-text tire size, e.g. "195/55 R15". */
  size: string | null;
}

/**
 * i18n key for a tires record's summary title: a single work item names the
 * job ("Rotación de neumáticos"), several or none fall back to the generic
 * "Mantenimiento de neumáticos". Keys live under `maintenance.tireTitles.*`.
 */
export function tireRecordTitleKey(work: TireWork[] | null | undefined): string {
  return work && work.length === 1
    ? `maintenance.tireTitles.${work[0]}`
    : 'maintenance.tireRecordGeneric';
}

/**
 * Part-job kinds offered by the "Qué se hizo" single-select. Unlike brakes
 * and tires (multi-select), a parts record has one main work — the derived
 * title needs a single verb ("Cambio de batería").
 */
export const PART_WORKS = ['change', 'repair', 'inspection'] as const;
export type PartWork = (typeof PART_WORKS)[number];

/**
 * Part-job specific data, stored in `maintenance_part_details` — one row
 * per component so a single record can cover several parts ("bujías y
 * cables") under a shared work.
 */
export interface PartDetails {
  /**
   * What was swapped/repaired, in selection order. Each entry is a
   * canonical catalog key ('battery', 'sparkPlugs'…) when picked from the
   * suggestions, or the user's own free text ('Alternador') — the UI
   * resolves keys to translated labels and passes free text through
   * verbatim.
   */
  components: string[];
  /** The one main work performed, shared by every component; null = not
   *  recorded. */
  work: PartWork | null;
}

/**
 * i18n key for a position set's summary when it matches a common group —
 * all four, the front pair, the rear pair, or front+rear pairs. Returns
 * null for partial mixes, which the UI renders as joined position labels.
 */
export function tirePositionGroupKey(positions: TirePosition[]): string | null {
  const has = (p: TirePosition) => positions.includes(p);
  const front = has('frontLeft') || has('frontRight');
  const rear = has('rearLeft') || has('rearRight');
  if (front && rear) {
    return positions.length === TIRE_POSITIONS.length
      ? 'maintenance.tirePositionsAll'
      : 'maintenance.tirePositionsFrontRear';
  }
  if (has('frontLeft') && has('frontRight')) return 'maintenance.tirePositionsFront';
  if (has('rearLeft') && has('rearRight')) return 'maintenance.tirePositionsRear';
  return null;
}

export interface MaintenanceRecord {
  id: number;
  vehicleId: number;
  category: MaintenanceCategory;
  /** Oil-change details; only present for `oil` records that have them. */
  oil: OilDetails | null;
  /** Brake-job details; only present for `brakes` records that have them. */
  brakes: BrakeDetails | null;
  /** Tire-job details; only present for `tires` records that have them. */
  tires: TireDetails | null;
  /** Part-job details; only present for `parts` records that have them. */
  parts: PartDetails | null;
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
   * not recorded, e.g. rows that predate the column). Legacy flag kept in
   * sync with {@link serviceLocation} by the repository.
   */
  atWorkshop: boolean | null;
  /**
   * Where the work was performed — the canonical field behind the Taller
   * filter. Applies to every category; pre-migration rows and records that
   * never stated it read `'unknown'`.
   */
  serviceLocation: ServiceLocation;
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
  /**
   * Where the work was performed (canonical field). When absent the
   * repository derives it: `parts` records map {@link atWorkshop}
   * (true→workshop, false→own, null→unknown) and everything else defaults
   * to `'unknown'`.
   */
  serviceLocation?: ServiceLocation;
  notes: string | null;
  /**
   * Oil-change details for `oil` records; null/undefined means no details.
   * On update, the detail row is replaced with exactly this value — absent or
   * all-null clears any previously stored oil data.
   */
  oil?: OilDetails | null;
  /**
   * Brake-job details for `brakes` records — same contract as {@link oil}:
   * on update the detail row is replaced with exactly this value.
   */
  brakes?: BrakeDetails | null;
  /** Tire-job details for `tires` records — same contract as {@link oil}. */
  tires?: TireDetails | null;
  /** Part-job details for `parts` records — same contract as {@link oil}. */
  parts?: PartDetails | null;
}
