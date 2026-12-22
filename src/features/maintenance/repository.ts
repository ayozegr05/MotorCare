/**
 * Maintenance repository — all SQL for the `maintenance_records` table.
 *
 * Functions take the database handle explicitly so they are unit-testable
 * with a fake. Callers resolve the handle via `getDatabase()`. All values
 * are bound parameters; nothing user-supplied is interpolated into SQL.
 */

import type { MaintenanceRecord, NewMaintenanceRecord } from '@/features/maintenance/types';

type BindValue = string | number | null;

/** Minimal subset of the expo-sqlite API used here (keeps tests native-free). */
export interface MaintenanceDatabase {
  runSync(sql: string, params: BindValue[]): { lastInsertRowId: number };
  getAllSync<T>(sql: string, params: BindValue[]): T[];
  getFirstSync<T>(sql: string, params: BindValue[]): T | null;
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
}

const COLUMNS = `id, vehicle_id, category, performed_at, odometer_km, cost,
  provider, notes, created_at, updated_at`;

function rowToRecord(row: MaintenanceRow): MaintenanceRecord {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    category: row.category,
    performedAt: row.performed_at,
    odometerKm: row.odometer_km,
    cost: row.cost,
    provider: row.provider,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Records of one vehicle, most recent maintenance first. */
export function listMaintenanceRecordsForVehicle(
  db: MaintenanceDatabase,
  vehicleId: number,
): MaintenanceRecord[] {
  return db
    .getAllSync<MaintenanceRow>(
      `SELECT ${COLUMNS} FROM maintenance_records
       WHERE vehicle_id = ?
       ORDER BY performed_at DESC, id DESC`,
      [vehicleId],
    )
    .map(rowToRecord);
}

export function getMaintenanceRecordById(
  db: MaintenanceDatabase,
  id: number,
): MaintenanceRecord | null {
  const row = db.getFirstSync<MaintenanceRow>(
    `SELECT ${COLUMNS} FROM maintenance_records WHERE id = ?`,
    [id],
  );
  return row ? rowToRecord(row) : null;
}

export function createMaintenanceRecord(
  db: MaintenanceDatabase,
  record: NewMaintenanceRecord,
  now: string = new Date().toISOString(),
): MaintenanceRecord {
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
  const created = getMaintenanceRecordById(db, result.lastInsertRowId);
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
  return getMaintenanceRecordById(db, id);
}

/** Hard delete: maintenance entries are disposable history, not archived. */
export function deleteMaintenanceRecord(db: MaintenanceDatabase, id: number): void {
  db.runSync('DELETE FROM maintenance_records WHERE id = ?', [id]);
}
