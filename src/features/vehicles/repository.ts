/**
 * Vehicle repository — all SQL for the `vehicles` table.
 *
 * Functions take the database handle explicitly so they are unit-testable
 * with a fake. Callers resolve the handle via `getDatabase()`. All values are
 * bound parameters; nothing user-supplied is interpolated into SQL.
 */

import type { NewVehicle, Vehicle } from '@/features/vehicles/types';

type BindValue = string | number | null;

/** Minimal subset of the expo-sqlite API used here (keeps tests native-free). */
export interface VehicleDatabase {
  runSync(sql: string, params: BindValue[]): { lastInsertRowId: number };
  getAllSync<T>(sql: string, params: BindValue[]): T[];
  getFirstSync<T>(sql: string, params: BindValue[]): T | null;
}

interface VehicleRow {
  id: number;
  vehicle_type: Vehicle['vehicleType'];
  make: string;
  model: string;
  year: number;
  engine: string;
  fuel_type: Vehicle['fuelType'];
  odometer_km: number;
  preferred_distance_unit: Vehicle['preferredDistanceUnit'];
  photo_uri: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  archived_at: string | null;
}

const COLUMNS = `id, vehicle_type, make, model, year, engine, fuel_type,
  odometer_km, preferred_distance_unit, photo_uri, notes,
  created_at, updated_at, archived_at`;

function rowToVehicle(row: VehicleRow): Vehicle {
  return {
    id: row.id,
    vehicleType: row.vehicle_type,
    make: row.make,
    model: row.model,
    year: row.year,
    engine: row.engine,
    fuelType: row.fuel_type,
    odometerKm: row.odometer_km,
    preferredDistanceUnit: row.preferred_distance_unit,
    photoUri: row.photo_uri,
    notes: row.notes,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    archivedAt: row.archived_at,
  };
}

/** Vehicles visible in the garage: never archived. */
export function listVehicles(db: VehicleDatabase): Vehicle[] {
  return db
    .getAllSync<VehicleRow>(
      `SELECT ${COLUMNS} FROM vehicles
       WHERE archived_at IS NULL
       ORDER BY created_at ASC, id ASC`,
      [],
    )
    .map(rowToVehicle);
}

export interface UsedMakeModel {
  make: string;
  model: string;
}

/**
 * Distinct make/model pairs ever entered (archived included — they are still
 * values the user typed). Powers the autocomplete suggestions in the form.
 */
export function listUsedMakeModels(db: VehicleDatabase): UsedMakeModel[] {
  return db.getAllSync<UsedMakeModel>(
    `SELECT DISTINCT make, model FROM vehicles ORDER BY make ASC, model ASC`,
    [],
  );
}

export function getVehicleById(db: VehicleDatabase, id: number): Vehicle | null {
  const row = db.getFirstSync<VehicleRow>(`SELECT ${COLUMNS} FROM vehicles WHERE id = ?`, [id]);
  return row ? rowToVehicle(row) : null;
}

export function createVehicle(
  db: VehicleDatabase,
  vehicle: NewVehicle,
  now: string = new Date().toISOString(),
): Vehicle {
  const result = db.runSync(
    `INSERT INTO vehicles (
      vehicle_type, make, model, year, engine, fuel_type,
      odometer_km, preferred_distance_unit, photo_uri, notes,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      vehicle.vehicleType,
      vehicle.make,
      vehicle.model,
      vehicle.year,
      vehicle.engine,
      vehicle.fuelType,
      vehicle.odometerKm,
      vehicle.preferredDistanceUnit,
      vehicle.photoUri,
      vehicle.notes,
      now,
      now,
    ],
  );
  const created = getVehicleById(db, result.lastInsertRowId);
  if (!created) {
    throw new Error('Vehicle insert did not return a row');
  }
  return created;
}

/**
 * Replaces the mutable fields of a vehicle. `archived_at`/`created_at` are
 * untouched; optional fields write through exactly what the (pre-filled) form
 * produced, so nothing is silently reset.
 */
export function updateVehicle(
  db: VehicleDatabase,
  id: number,
  vehicle: NewVehicle,
  now: string = new Date().toISOString(),
): Vehicle | null {
  db.runSync(
    `UPDATE vehicles SET
      vehicle_type = ?, make = ?, model = ?, year = ?, engine = ?,
      fuel_type = ?, odometer_km = ?, preferred_distance_unit = ?,
      photo_uri = ?, notes = ?, updated_at = ?
    WHERE id = ?`,
    [
      vehicle.vehicleType,
      vehicle.make,
      vehicle.model,
      vehicle.year,
      vehicle.engine,
      vehicle.fuelType,
      vehicle.odometerKm,
      vehicle.preferredDistanceUnit,
      vehicle.photoUri,
      vehicle.notes,
      now,
      id,
    ],
  );
  return getVehicleById(db, id);
}

export function updateOdometer(
  db: VehicleDatabase,
  id: number,
  odometerKm: number,
  now: string = new Date().toISOString(),
): void {
  db.runSync('UPDATE vehicles SET odometer_km = ?, updated_at = ? WHERE id = ?', [
    odometerKm,
    now,
    id,
  ]);
}

/** Soft delete: marks the vehicle archived, preserving its data. */
export function archiveVehicle(
  db: VehicleDatabase,
  id: number,
  now: string = new Date().toISOString(),
): void {
  db.runSync(
    `UPDATE vehicles SET archived_at = ?, updated_at = ?
     WHERE id = ? AND archived_at IS NULL`,
    [now, now, id],
  );
}
