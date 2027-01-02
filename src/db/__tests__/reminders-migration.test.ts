import { afterEach, describe, expect, it } from '@jest/globals';

import { applyMigrations, migrations } from '@/db/migrations';

interface TestStatement {
  run(...params: unknown[]): { lastInsertRowid: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
  all(...params: unknown[]): Record<string, unknown>[];
}

interface TestDatabase {
  close(): void;
  exec(sql: string): void;
  prepare(sql: string): TestStatement;
}

// Node 24 provides node:sqlite, used by CI. The project's Expo TypeScript
// config does not include Node's built-in module declarations.
// eslint-disable-next-line @typescript-eslint/no-require-imports -- load the Node 24 test-only SQLite engine
const { DatabaseSync } = require('node:sqlite') as {
  DatabaseSync: new (path: string) => TestDatabase;
};

let db: TestDatabase | null = null;

afterEach(() => {
  db?.close();
  db = null;
});

function open(): TestDatabase {
  db = new DatabaseSync(':memory:');
  return db;
}

/** Minimal MigrationDatabase shim over node:sqlite. */
function asMigrationDb(native: TestDatabase) {
  return {
    execSync: (sql: string) => native.exec(sql),
    getFirstSync: <T>(sql: string) => (native.prepare(sql).get() as T | undefined) ?? null,
  };
}

function seedVehicle(native: TestDatabase): number {
  native.exec(
    `INSERT INTO vehicles (
      vehicle_type, make, model, year, engine, fuel_type, odometer_km,
      created_at, updated_at
    ) VALUES ('car', 'Seat', 'Ibiza', 2018, '1.0', 'petrol', 100000,
      '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
  );
  return Number(native.prepare('SELECT last_insert_rowid() AS id').get()!.id);
}

describe('migration 14 — create_reminders', () => {
  it('creates the reminders table with cadence CHECK and cascade', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);

    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years',
        '2026-01-01T00:00:00.000Z', '2026-01-01T00:00:00.000Z')`,
    );
    const row = native.prepare('SELECT * FROM reminders').get()!;
    expect(row.title).toBe('Correa');
    expect(row.active).toBe(1);

    /* The cadence CHECK rejects non-positive values and unknown units —
     * weeks became valid in migration 18; days never did. */
    expect(() =>
      native.exec(
        `INSERT INTO reminders (
          vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
        ) VALUES (${vehicleId}, 'X', 0, 'years', 'a', 'b')`,
      ),
    ).toThrow();
    expect(() =>
      native.exec(
        `INSERT INTO reminders (
          vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
        ) VALUES (${vehicleId}, 'X', 5, 'days', 'a', 'b')`,
      ),
    ).toThrow();
  });

  it('adds active flags to vehicle_oil_maintenance defaulting to enabled', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO vehicle_oil_maintenance (
        vehicle_id, oil_change_days, updated_at
      ) VALUES (${vehicleId}, 180, '2026-01-01T00:00:00.000Z')`,
    );
    const row = native.prepare('SELECT * FROM vehicle_oil_maintenance').get()!;
    expect(row.oil_reminder_active).toBe(1);
    expect(row.level_check_reminder_active).toBe(1);
  });

  it('keeps existing config rows intact when migrating from 13', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations.slice(0, 13));
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO vehicle_oil_maintenance (
        vehicle_id, oil_type, oil_change_km, oil_change_days, updated_at
      ) VALUES (${vehicleId}, '10W-40', 15000, 365, '2026-01-01T00:00:00.000Z')`,
    );
    applyMigrations(asMigrationDb(native), migrations);
    const row = native.prepare('SELECT * FROM vehicle_oil_maintenance').get()!;
    expect(row.oil_type).toBe('10W-40');
    expect(row.oil_change_km).toBe(15000);
    expect(row.oil_reminder_active).toBe(1);
  });

  it('migration 15 adds the link and snooze columns', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years', 'a', 'b')`,
    );
    const row = native.prepare('SELECT * FROM reminders').get()!;
    expect(row.last_record_id).toBeNull();
    expect(row.postponed_until).toBeNull();

    /* The snooze date stores ISO text; the link accepts a record id. */
    native.exec(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, created_at, updated_at
      ) VALUES (${vehicleId}, 'parts', '2026-01-15', 'a', 'b')`,
    );
    const recordId = Number(native.prepare('SELECT last_insert_rowid() AS id').get()!.id);
    native.exec(
      `UPDATE reminders SET last_record_id = ${recordId}, postponed_until = '2026-02-01'`,
    );
    const updated = native.prepare('SELECT * FROM reminders').get()!;
    expect(updated.last_record_id).toBe(recordId);
    expect(updated.postponed_until).toBe('2026-02-01');
  });

  it('deleting the linked record SET NULLs the link, never the reminder', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    native.exec('PRAGMA foreign_keys = ON');
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, created_at, updated_at
      ) VALUES (${vehicleId}, 'parts', '2026-01-15', 'a', 'b')`,
    );
    const recordId = Number(native.prepare('SELECT last_insert_rowid() AS id').get()!.id);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, last_record_id, created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years', ${recordId}, 'a', 'b')`,
    );
    native.exec(`DELETE FROM maintenance_records WHERE id = ${recordId}`);
    const row = native.prepare('SELECT * FROM reminders').get()!;
    expect(row).toBeDefined();
    expect(row.last_record_id).toBeNull();
  });

  it('migration 16: baseline_origin accepts only NULL or started_now', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years', 'a', 'b')`,
    );
    const row = native.prepare('SELECT * FROM reminders').get()!;
    expect(row.baseline_origin).toBeNull();

    native.exec(`UPDATE reminders SET baseline_origin = 'started_now'`);
    expect(native.prepare('SELECT baseline_origin FROM reminders').get()!.baseline_origin).toBe(
      'started_now',
    );
    expect(() => native.exec(`UPDATE reminders SET baseline_origin = 'linked_record'`)).toThrow();
  });

  it('migration 16 preserves every existing row and baseline column', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit,
        last_done_at, last_done_km, created_at, updated_at
      ) VALUES (${vehicleId}, 'Legacy', 5, 'years', '2022-03-20', 198000, 'a', 'b')`,
    );
    const row = native.prepare('SELECT * FROM reminders').get()!;
    expect(row.last_done_at).toBe('2022-03-20');
    expect(row.last_done_km).toBe(198000);
    expect(row.baseline_origin).toBeNull();
  });

  it('migration 17 rebuilds the table widening the origin CHECK', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years', 'a', 'b')`,
    );
    /* 'none' is now a valid explicit decision… */
    native.exec(`UPDATE reminders SET baseline_origin = 'none'`);
    expect(native.prepare('SELECT baseline_origin FROM reminders').get()!.baseline_origin).toBe(
      'none',
    );
    /* …and anything else is still rejected. */
    expect(() => native.exec(`UPDATE reminders SET baseline_origin = 'bogus'`)).toThrow();
  });

  it('migration 17 preserves rows, dates, links and the vehicle index', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    native.exec('PRAGMA foreign_keys = ON');
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, created_at, updated_at
      ) VALUES (${vehicleId}, 'parts', '2026-01-15', 'a', 'b')`,
    );
    const recordId = Number(native.prepare('SELECT last_insert_rowid() AS id').get()!.id);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit,
        last_done_at, last_done_km, last_record_id, baseline_origin,
        created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years',
        '2022-03-20', 198000, ${recordId}, 'started_now', 'a', 'b')`,
    );
    const row = native.prepare('SELECT * FROM reminders').get()!;
    expect(row.last_done_at).toBe('2022-03-20');
    expect(row.last_done_km).toBe(198000);
    expect(row.last_record_id).toBe(recordId);
    expect(row.baseline_origin).toBe('started_now');
    /* The rebuild recreated the index and kept the FK constraints working:
     * deleting the record still SET NULLs the link. */
    native.exec(`DELETE FROM maintenance_records WHERE id = ${recordId}`);
    expect(native.prepare('SELECT last_record_id FROM reminders').get()!.last_record_id).toBeNull();
    const indexes = native
      .prepare(`SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'reminders'`)
      .all();
    expect(indexes.some((i) => i.name === 'reminders_vehicle_idx')).toBe(true);
  });

  it('synced snooze columns live in vehicle_oil_maintenance', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO vehicle_oil_maintenance (
        vehicle_id, oil_change_days, updated_at
      ) VALUES (${vehicleId}, 180, '2026-01-01T00:00:00.000Z')`,
    );
    const row = native.prepare('SELECT * FROM vehicle_oil_maintenance').get()!;
    expect(row.oil_postponed_until).toBeNull();
    expect(row.level_check_postponed_until).toBeNull();
  });

  it('cascades reminder deletion with the vehicle', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    native.exec('PRAGMA foreign_keys = ON');
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
      ) VALUES (${vehicleId}, 'Correa', 5, 'years', 'a', 'b')`,
    );
    native.exec(`DELETE FROM vehicles WHERE id = ${vehicleId}`);
    expect(native.prepare('SELECT COUNT(*) AS n FROM reminders').get()!.n).toBe(0);
  });

  it('migration 18: cadence_unit accepts weeks and still rejects bogus units', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    const vehicleId = seedVehicle(native);
    native.exec(
      `INSERT INTO reminders (
        vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
      ) VALUES (${vehicleId}, 'Arrancar moto', 1, 'weeks', 'a', 'b')`,
    );
    expect(native.prepare('SELECT cadence_unit FROM reminders').get()!.cadence_unit).toBe('weeks');
    expect(() =>
      native.exec(
        `INSERT INTO reminders (
          vehicle_id, title, cadence_value, cadence_unit, created_at, updated_at
        ) VALUES (${vehicleId}, 'Bogus', 1, 'days', 'a', 'b')`,
      ),
    ).toThrow();
  });
});
