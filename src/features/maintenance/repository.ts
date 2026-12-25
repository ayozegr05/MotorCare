/**
 * Maintenance repository — all SQL for the `maintenance_records` table.
 *
 * Functions take the database handle explicitly so they are unit-testable
 * with a fake. Callers resolve the handle via `getDatabase()`. All values
 * are bound parameters; nothing user-supplied is interpolated into SQL.
 */

import type {
  MaintenanceRecord,
  NewMaintenanceRecord,
  OilDetails,
} from '@/features/maintenance/types';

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
  notes: string | null;
  created_at: string;
  updated_at: string;
  /** Joined from maintenance_oil_details; null when the record has none. */
  oil_type: string | null;
  oil_filter: string | null;
  liters: number | null;
}

const COLUMNS = `id, vehicle_id, category, performed_at, odometer_km, cost,
  provider, notes, created_at, updated_at,
  d.oil_type, d.oil_filter, d.liters`;

function rowToRecord(row: MaintenanceRow): MaintenanceRecord {
  const oil: OilDetails | null =
    row.category === 'oil' &&
    ((row.oil_type ?? null) !== null ||
      (row.oil_filter ?? null) !== null ||
      (row.liters ?? null) !== null)
      ? { oilType: row.oil_type, oilFilter: row.oil_filter, liters: row.liters }
      : null;
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    category: row.category,
    performedAt: row.performed_at,
    odometerKm: row.odometer_km,
    cost: row.cost,
    provider: row.provider,
    notes: row.notes,
    oil,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/**
 * Detail rows are only written when at least one oil field has a value — an
 * all-null oil object means "no oil data" and leaves the table untouched.
 */
function hasOilData(oil: OilDetails | null | undefined): oil is OilDetails {
  return !!oil && (oil.oilType !== null || oil.oilFilter !== null || oil.liters !== null);
}

/**
 * Replaces the record's oil details with exactly `oil` (empty clears them).
 * Oil data is only stored for `oil` records — the persistence layer itself
 * enforces the invariant instead of trusting callers: a non-oil category
 * always clears the detail row and never writes one.
 */
function writeOilDetails(
  db: MaintenanceDatabase,
  recordId: number,
  category: MaintenanceRecord['category'],
  oil: OilDetails | null | undefined,
): void {
  db.runSync('DELETE FROM maintenance_oil_details WHERE record_id = ?', [recordId]);
  if (category === 'oil' && hasOilData(oil)) {
    db.runSync(
      `INSERT INTO maintenance_oil_details (record_id, oil_type, oil_filter, liters)
       VALUES (?, ?, ?, ?)`,
      [recordId, oil.oilType, oil.oilFilter, oil.liters],
    );
  }
}

/** Records of one vehicle, most recent maintenance first. */
export function listMaintenanceRecordsForVehicle(
  db: MaintenanceDatabase,
  vehicleId: number,
): MaintenanceRecord[] {
  return db
    .getAllSync<MaintenanceRow>(
      `SELECT ${COLUMNS} FROM maintenance_records
       LEFT JOIN maintenance_oil_details d ON d.record_id = id
       WHERE vehicle_id = ?
       ORDER BY performed_at DESC, id DESC`,
      [vehicleId],
    )
    .map(rowToRecord);
}

/** Most recent record of one category for a vehicle; null when none exists. */
export function getLatestMaintenanceRecordForCategory(
  db: MaintenanceDatabase,
  vehicleId: number,
  category: MaintenanceRecord['category'],
): MaintenanceRecord | null {
  const row = db.getFirstSync<MaintenanceRow>(
    `SELECT ${COLUMNS} FROM maintenance_records
     LEFT JOIN maintenance_oil_details d ON d.record_id = id
     WHERE vehicle_id = ? AND category = ?
     ORDER BY performed_at DESC, id DESC LIMIT 1`,
    [vehicleId, category],
  );
  return row ? rowToRecord(row) : null;
}

export function getMaintenanceRecordById(
  db: MaintenanceDatabase,
  id: number,
): MaintenanceRecord | null {
  const row = db.getFirstSync<MaintenanceRow>(
    `SELECT ${COLUMNS} FROM maintenance_records
     LEFT JOIN maintenance_oil_details d ON d.record_id = id
     WHERE id = ?`,
    [id],
  );
  return row ? rowToRecord(row) : null;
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
        provider, notes, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        record.vehicleId,
        record.category,
        record.performedAt,
        record.odometerKm,
        record.cost,
        record.provider,
        record.notes,
        now,
        now,
      ],
    );
    writeOilDetails(db, result.lastInsertRowId, record.category, record.oil);
    created = getMaintenanceRecordById(db, result.lastInsertRowId);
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
        provider = ?, notes = ?, updated_at = ?
      WHERE id = ?`,
      [
        record.category,
        record.performedAt,
        record.odometerKm,
        record.cost,
        record.provider,
        record.notes,
        now,
        id,
      ],
    );
    writeOilDetails(db, id, record.category, record.oil);
    updated = getMaintenanceRecordById(db, id);
  });
  return updated;
}

/** Hard delete: maintenance entries are disposable history, not archived. */
export function deleteMaintenanceRecord(db: MaintenanceDatabase, id: number): void {
  db.runSync('DELETE FROM maintenance_records WHERE id = ?', [id]);
}
