/**
 * Maintenance repository — all SQL for the `maintenance_records` table.
 *
 * Functions take the database handle explicitly so they are unit-testable
 * with a fake. Callers resolve the handle via `getDatabase()`. All values
 * are bound parameters; nothing user-supplied is interpolated into SQL.
 */

import type {
  BrakeAxle,
  BrakeDetails,
  BrakeWork,
  MaintenanceRecord,
  NewMaintenanceRecord,
  OilDetails,
  PartDetails,
  PartWork,
  ServiceLocation,
  TireDetails,
  TirePosition,
  TireWork,
} from '@/features/maintenance/types';
import { BRAKE_WORKS, PART_WORKS, TIRE_POSITIONS, TIRE_WORKS } from '@/features/maintenance/types';

type BindValue = string | number | null;

/** Minimal subset of the expo-sqlite API used here (keeps tests native-free). */
export interface MaintenanceDatabase {
  runSync(sql: string, params: BindValue[]): { lastInsertRowId: number };
  getAllSync<T>(sql: string, params: BindValue[]): T[];
  getFirstSync<T>(sql: string, params: BindValue[]): T | null;
  withTransactionSync(task: () => void): void;
}

interface MaintenanceRow {
  id: number;
  vehicle_id: number;
  category: MaintenanceRecord['category'];
  performed_at: string;
  odometer_km: number | null;
  cost: number | null;
  provider: string | null;
  /** Workshop flag; null for non-parts records and pre-migration rows. */
  at_workshop: number | null;
  /** Canonical service location; null only on pre-migration rows. */
  service_location: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  /** Joined from maintenance_oil_details; null when the record has none. */
  oil_type: string | null;
  oil_filter: string | null;
  oil_filter_included: number | null;
  liters: number | null;
  /** Joined from maintenance_brake_details; null when the record has none. */
  brake_work: string | null;
  brake_axle: string | null;
  /** Joined from maintenance_tire_details; null when the record has none. */
  tire_work: string | null;
  tire_positions: string | null;
  tire_brand: string | null;
  tire_size: string | null;
}

const COLUMNS = `id, vehicle_id, category, performed_at, odometer_km, cost,
  provider, at_workshop, service_location, notes, created_at, updated_at,
  d.oil_type, d.oil_filter, d.oil_filter_included, d.liters,
  b.work AS brake_work, b.axle AS brake_axle,
  t.work AS tire_work, t.positions AS tire_positions, t.brand AS tire_brand,
  t.size AS tire_size`;

/* Part details are one row per component (multi-select), so they can't
 * ride the main 1:1 joins — {@link loadPartDetails} fetches them in a
 * second query grouped by record. */
const JOINS = `LEFT JOIN maintenance_oil_details d ON d.record_id = id
       LEFT JOIN maintenance_brake_details b ON b.record_id = id
       LEFT JOIN maintenance_tire_details t ON t.record_id = id`;

/**
 * Parses the stored `pads,discs` key list into canonical-ordered
 * {@link BrakeWork} values; unknown legacy keys are dropped, not fatal.
 */
function parseBrakeWork(raw: string | null): BrakeWork[] {
  if (!raw) return [];
  const known = new Set(raw.split(','));
  return BRAKE_WORKS.filter((work) => known.has(work));
}

/**
 * All part-detail rows for the given records, grouped into
 * `recordId → PartDetails`. Row order (rowid) preserves the component
 * selection order the user made in the form.
 */
function loadPartDetails(db: MaintenanceDatabase, recordIds: number[]): Map<number, PartDetails> {
  const parts = new Map<number, PartDetails>();
  if (recordIds.length === 0) return parts;
  const rows = db.getAllSync<{ record_id: number; component: string; work: string | null }>(
    `SELECT record_id, component, work FROM maintenance_part_details
     WHERE record_id IN (${recordIds.map(() => '?').join(',')})
     ORDER BY record_id, rowid`,
    recordIds,
  );
  for (const row of rows) {
    const entry = parts.get(row.record_id) ?? { components: [], works: [] };
    entry.components.push(row.component);
    /* The stored value is a comma-separated work list ("change,repair") —
     * same convention as brakes'/tires' work columns. */
    for (const work of (row.work ?? '').split(',')) {
      const key = work.trim();
      if (key !== '' && !entry.works.includes(key as PartWork)) {
        entry.works.push(key as PartWork);
      }
    }
    parts.set(row.record_id, entry);
  }
  return parts;
}

function rowToRecord(row: MaintenanceRow, parts: PartDetails | null = null): MaintenanceRecord {
  const oil: OilDetails | null =
    row.category === 'oil' &&
    ((row.oil_type ?? null) !== null ||
      (row.oil_filter ?? null) !== null ||
      (row.oil_filter_included ?? null) !== null ||
      (row.liters ?? null) !== null)
      ? {
          oilType: row.oil_type,
          oilFilter: row.oil_filter,
          oilFilterIncluded: row.oil_filter_included == null ? null : row.oil_filter_included === 1,
          liters: row.liters,
        }
      : null;
  const work = parseBrakeWork(row.brake_work);
  const brakes: BrakeDetails | null =
    row.category === 'brakes' && (work.length > 0 || row.brake_axle !== null)
      ? {
          work,
          axle: (row.brake_axle as BrakeAxle | null) ?? null,
        }
      : null;
  const tireWork = parseTireWork(row.tire_work);
  const tirePositions = parseTirePositions(row.tire_positions);
  const tires: TireDetails | null =
    row.category === 'tires' &&
    (tireWork.length > 0 ||
      tirePositions.length > 0 ||
      row.tire_brand !== null ||
      row.tire_size !== null)
      ? {
          work: tireWork,
          positions: tirePositions,
          brand: row.tire_brand,
          size: row.tire_size,
        }
      : null;
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    category: row.category,
    performedAt: row.performed_at,
    odometerKm: row.odometer_km,
    cost: row.cost,
    provider: row.provider,
    atWorkshop: row.at_workshop == null ? null : row.at_workshop === 1,
    serviceLocation: (row.service_location as ServiceLocation | null) ?? 'unknown',
    notes: row.notes,
    oil,
    brakes,
    tires,
    parts: row.category === 'parts' ? parts : null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Detail rows are only written when at least one oil field has a value — an
 * all-null oil object means "no oil data" and leaves the table untouched.
 */
function hasOilData(oil: OilDetails | null | undefined): oil is OilDetails {
  return (
    !!oil &&
    (oil.oilType !== null ||
      oil.oilFilter !== null ||
      oil.oilFilterIncluded !== null ||
      oil.liters !== null)
  );
}

/**
 * Replaces the record's oil details with exactly `oil` (empty clears them).
 * Oil data is only stored for `oil` records — the persistence layer itself
 * enforces the invariant instead of trusting callers: a non-oil category
 * always clears the detail row and never writes one.
 */
/**
 * Detail rows are only written when work or axle carries a value — an empty
 * brakes object means "no brake data" and leaves the table untouched.
 */
function hasBrakeData(brakes: BrakeDetails | null | undefined): brakes is BrakeDetails {
  return !!brakes && (brakes.work.length > 0 || brakes.axle !== null);
}

/**
 * Parses the stored `frontLeft,rearRight` key list into canonical-ordered
 * {@link TirePosition} values; unknown legacy keys are dropped, not fatal.
 */
function parseTirePositions(raw: string | null): TirePosition[] {
  if (!raw) return [];
  const known = new Set(raw.split(','));
  return TIRE_POSITIONS.filter((position) => known.has(position));
}

/** Same parser as {@link parseBrakeWork}, for the tire work list. */
function parseTireWork(raw: string | null): TireWork[] {
  if (!raw) return [];
  const known = new Set(raw.split(','));
  return TIRE_WORKS.filter((work) => known.has(work));
}

/**
 * Detail rows are only written when some tire field carries a value — an
 * all-empty tires object means "no tire data" and leaves the table untouched.
 */
function hasTireData(tires: TireDetails | null | undefined): tires is TireDetails {
  return (
    !!tires &&
    (tires.work.length > 0 ||
      tires.positions.length > 0 ||
      tires.brand !== null ||
      tires.size !== null)
  );
}

/**
 * Same contract as {@link writeBrakeDetails}: replaces the record's tire
 * details with exactly `tires`; non-tires categories always clear the row.
 */
function writeTireDetails(
  db: MaintenanceDatabase,
  recordId: number,
  category: MaintenanceRecord['category'],
  tires: TireDetails | null | undefined,
): void {
  db.runSync('DELETE FROM maintenance_tire_details WHERE record_id = ?', [recordId]);
  if (category === 'tires' && hasTireData(tires)) {
    db.runSync(
      `INSERT INTO maintenance_tire_details (record_id, work, positions, brand, size)
       VALUES (?, ?, ?, ?, ?)`,
      [recordId, tires.work.join(','), tires.positions.join(','), tires.brand, tires.size],
    );
  }
}

/**
 * Same contract as {@link writeOilDetails}: replaces the record's brake
 * details with exactly `brakes`; non-brakes categories always clear the row.
 */
function writeBrakeDetails(
  db: MaintenanceDatabase,
  recordId: number,
  category: MaintenanceRecord['category'],
  brakes: BrakeDetails | null | undefined,
): void {
  db.runSync('DELETE FROM maintenance_brake_details WHERE record_id = ?', [recordId]);
  if (category === 'brakes' && hasBrakeData(brakes)) {
    db.runSync(
      `INSERT INTO maintenance_brake_details (record_id, work, axle)
       VALUES (?, ?, ?)`,
      [recordId, brakes.work.join(','), brakes.axle],
    );
  }
}

/**
 * Detail rows are only written when at least one component is present —
 * an all-empty parts object means "no part data" and leaves the table
 * untouched. A work with no component has nowhere to live (component is
 * part of the PK) and is dropped. Unknown legacy work keys are dropped
 * on write; read keeps whatever is stored.
 */
function hasPartData(parts: PartDetails | null | undefined): parts is PartDetails {
  return !!parts && parts.components.length > 0;
}

/**
 * Same contract as {@link writeOilDetails}: replaces the record's part
 * details with exactly `parts` — one row per component sharing the work;
 * non-parts categories always clear the rows.
 */
function writePartDetails(
  db: MaintenanceDatabase,
  recordId: number,
  category: MaintenanceRecord['category'],
  parts: PartDetails | null | undefined,
): void {
  db.runSync('DELETE FROM maintenance_part_details WHERE record_id = ?', [recordId]);
  if (category === 'parts' && hasPartData(parts)) {
    /* Works are stored comma-separated, canonical order; unknown keys are
     * dropped on write. An empty list lands as NULL ("not recorded"). */
    const works = PART_WORKS.filter((work) => parts.works.includes(work));
    const work = works.length > 0 ? works.join(',') : null;
    for (const component of new Set(parts.components)) {
      db.runSync(
        `INSERT INTO maintenance_part_details (record_id, component, work)
         VALUES (?, ?, ?)`,
        [recordId, component, work],
      );
    }
  }
}

function writeOilDetails(
  db: MaintenanceDatabase,
  recordId: number,
  category: MaintenanceRecord['category'],
  oil: OilDetails | null | undefined,
): void {
  db.runSync('DELETE FROM maintenance_oil_details WHERE record_id = ?', [recordId]);
  if (category === 'oil' && hasOilData(oil)) {
    db.runSync(
      `INSERT INTO maintenance_oil_details
        (record_id, oil_type, oil_filter, oil_filter_included, liters)
       VALUES (?, ?, ?, ?, ?)`,
      [
        recordId,
        oil.oilType,
        oil.oilFilter,
        oil.oilFilterIncluded === null ? null : oil.oilFilterIncluded ? 1 : 0,
        oil.liters,
      ],
    );
  }
}

/**
 * Raises the vehicle's odometer to the record's mileage — monotonic only:
 * an equal or lower record odometer never shrinks `vehicles.odometer_km`.
 * Runs inside the caller's transaction so a failure rolls the whole write
 * back together with the maintenance row.
 */
function syncVehicleOdometer(
  db: MaintenanceDatabase,
  vehicleId: number,
  odometerKm: number | null,
  now: string,
): void {
  if (odometerKm === null) {
    return;
  }
  db.runSync(
    'UPDATE vehicles SET odometer_km = ?, updated_at = ? WHERE id = ? AND odometer_km < ?',
    [odometerKm, now, vehicleId, odometerKm],
  );
}

/**
 * Same invariant as `writeOilDetails` for the workshop flag: the column only
 * carries meaning for `parts` records, so the persistence layer nulls it for
 * every other category instead of trusting callers.
 */
function toAtWorkshop(
  category: MaintenanceRecord['category'],
  atWorkshop: boolean | null | undefined,
  serviceLocation: ServiceLocation | undefined,
): number | null {
  // parts: 1 = workshop did it, 0 = DIY, null = not specified (a legacy NULL
  // is preserved — only an explicit choice writes 0 or 1). Other categories
  // always store null: the column carries no meaning for them. Callers that
  // speak the new field get it translated back so both columns agree.
  if (category !== 'parts') return null;
  if (atWorkshop === true) return 1;
  if (atWorkshop === false) return 0;
  return serviceLocation === 'workshop' ? 1 : serviceLocation === 'own' ? 0 : null;
}

/**
 * Canonical service_location for a write. `parts` records still arrive
 * through the legacy atWorkshop flag, which the repository translates so
 * the form needs no change; every other category takes the explicit value
 * or defaults to 'unknown'.
 */
function toServiceLocation(
  record: NewMaintenanceRecord | Omit<NewMaintenanceRecord, 'vehicleId'>,
): ServiceLocation {
  if (record.category === 'parts') {
    if (record.atWorkshop === true) return 'workshop';
    if (record.atWorkshop === false) return 'own';
    return record.serviceLocation ?? 'unknown';
  }
  return record.serviceLocation ?? 'unknown';
}

/** Records of one vehicle, most recent maintenance first. */
export function listMaintenanceRecordsForVehicle(
  db: MaintenanceDatabase,
  vehicleId: number,
): MaintenanceRecord[] {
  const rows = db.getAllSync<MaintenanceRow>(
    `SELECT ${COLUMNS} FROM maintenance_records
     ${JOINS}
     WHERE vehicle_id = ?
     ORDER BY performed_at DESC, id DESC`,
    [vehicleId],
  );
  const parts = loadPartDetails(
    db,
    rows.map((row) => row.id),
  );
  return rows.map((row) => rowToRecord(row, parts.get(row.id) ?? null));
}

/** Most recent record of one category for a vehicle; null when none exists. */
export function getLatestMaintenanceRecordForCategory(
  db: MaintenanceDatabase,
  vehicleId: number,
  category: MaintenanceRecord['category'],
): MaintenanceRecord | null {
  const row = db.getFirstSync<MaintenanceRow>(
    `SELECT ${COLUMNS} FROM maintenance_records
     ${JOINS}
     WHERE vehicle_id = ? AND category = ?
     ORDER BY performed_at DESC, id DESC LIMIT 1`,
    [vehicleId, category],
  );
  return row ? rowToRecord(row, loadPartDetails(db, [row.id]).get(row.id) ?? null) : null;
}

/**
 * Distinct tire brands ever saved, most-used first — powers the brand
 * autocomplete next to the bundled catalog (values the user typed win).
 */
export function listUsedTireBrands(db: MaintenanceDatabase): string[] {
  return db
    .getAllSync<{ brand: string }>(
      `SELECT brand FROM maintenance_tire_details
       WHERE brand IS NOT NULL AND TRIM(brand) != ''
       GROUP BY brand
       ORDER BY COUNT(*) DESC, brand ASC`,
      [],
    )
    .map((row) => row.brand);
}

/**
 * Distinct part components ever saved, most-used first — powers the
 * component autocomplete next to the bundled catalog (values the user
 * typed win). Catalog keys and free text are returned verbatim; the UI
 * resolves keys to translated labels.
 */
export function listUsedPartComponents(db: MaintenanceDatabase): string[] {
  return db
    .getAllSync<{ component: string }>(
      `SELECT component FROM maintenance_part_details
       WHERE component IS NOT NULL AND TRIM(component) != ''
       GROUP BY component
       ORDER BY COUNT(*) DESC, component ASC`,
      [],
    )
    .map((row) => row.component);
}

export function getMaintenanceRecordById(
  db: MaintenanceDatabase,
  id: number,
): MaintenanceRecord | null {
  const row = db.getFirstSync<MaintenanceRow>(
    `SELECT ${COLUMNS} FROM maintenance_records
     ${JOINS}
     WHERE id = ?`,
    [id],
  );
  return row ? rowToRecord(row, loadPartDetails(db, [row.id]).get(row.id) ?? null) : null;
}

export function createMaintenanceRecord(
  db: MaintenanceDatabase,
  record: NewMaintenanceRecord,
  now: string = new Date().toISOString(),
): MaintenanceRecord {
  // Record + oil details commit together: a detail failure rolls the
  // main INSERT back too, and the original error propagates to callers.
  let created: MaintenanceRecord | null = null;
  db.withTransactionSync(() => {
    const result = db.runSync(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, odometer_km, cost,
        provider, at_workshop, service_location, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.vehicleId,
        record.category,
        record.performedAt,
        record.odometerKm,
        record.cost,
        record.provider,
        toAtWorkshop(record.category, record.atWorkshop, record.serviceLocation),
        toServiceLocation(record),
        record.notes,
        now,
        now,
      ],
    );
    writeOilDetails(db, result.lastInsertRowId, record.category, record.oil);
    writeBrakeDetails(db, result.lastInsertRowId, record.category, record.brakes);
    writeTireDetails(db, result.lastInsertRowId, record.category, record.tires);
    writePartDetails(db, result.lastInsertRowId, record.category, record.parts);
    created = getMaintenanceRecordById(db, result.lastInsertRowId);
    if (created) {
      syncVehicleOdometer(db, created.vehicleId, record.odometerKm, now);
    }
  });
  if (!created) {
    throw new Error('Maintenance record insert did not return a row');
  }
  return created;
}

/**
 * Replaces the mutable fields of a record. `vehicle_id`/`created_at` are
 * untouched; optional fields write through exactly what the (pre-filled)
 * form produced, so nothing is silently reset.
 */
export function updateMaintenanceRecord(
  db: MaintenanceDatabase,
  id: number,
  record: Omit<NewMaintenanceRecord, 'vehicleId'>,
  now: string = new Date().toISOString(),
): MaintenanceRecord | null {
  // UPDATE + detail DELETE/INSERT are one transaction: any detail failure
  // leaves the record and its previous detail exactly as they were.
  let updated: MaintenanceRecord | null = null;
  db.withTransactionSync(() => {
    db.runSync(
      `UPDATE maintenance_records SET
        category = ?, performed_at = ?, odometer_km = ?, cost = ?,
        provider = ?, at_workshop = ?, service_location = ?, notes = ?,
        updated_at = ?
      WHERE id = ?`,
      [
        record.category,
        record.performedAt,
        record.odometerKm,
        record.cost,
        record.provider,
        toAtWorkshop(record.category, record.atWorkshop, record.serviceLocation),
        toServiceLocation(record),
        record.notes,
        now,
        id,
      ],
    );
    writeOilDetails(db, id, record.category, record.oil);
    writeBrakeDetails(db, id, record.category, record.brakes);
    writeTireDetails(db, id, record.category, record.tires);
    writePartDetails(db, id, record.category, record.parts);
    updated = getMaintenanceRecordById(db, id);
    if (updated) {
      syncVehicleOdometer(db, updated.vehicleId, record.odometerKm, now);
    }
  });
  return updated;
}

/** Hard delete: maintenance entries are disposable history, not archived. */
export function deleteMaintenanceRecord(db: MaintenanceDatabase, id: number): void {
  db.runSync('DELETE FROM maintenance_records WHERE id = ?', [id]);
}
