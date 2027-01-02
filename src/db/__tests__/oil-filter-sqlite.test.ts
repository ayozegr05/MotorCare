import { afterEach, describe, expect, it } from '@jest/globals';

import { applyMigrations, migrations } from '@/db/migrations';
import {
  createMaintenanceRecord,
  updateMaintenanceRecord,
  type MaintenanceDatabase,
} from '@/features/maintenance/repository';
import type { NewMaintenanceRecord } from '@/features/maintenance/types';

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

/**
 * Minimal MaintenanceDatabase shim over node:sqlite. `onRun` lets a test
 * intercept a statement (e.g. force the vehicle update to fail) while the
 * real engine executes everything else — so rollbacks are genuine.
 */
function asMaintenanceDb(native: TestDatabase, onRun?: (sql: string) => void): MaintenanceDatabase {
  return {
    runSync: (sql, params) => {
      onRun?.(sql);
      const result = native.prepare(sql).run(...(params as never[]));
      return { lastInsertRowId: Number(result.lastInsertRowid) };
    },
    getAllSync: <T>(sql: string, params: unknown[]) =>
      native.prepare(sql).all(...(params as never[])) as T[],
    getFirstSync: <T>(sql: string, params: unknown[]) =>
      (native.prepare(sql).get(...(params as never[])) as T | undefined) ?? null,
    withTransactionSync: (task) => {
      native.exec('BEGIN');
      try {
        task();
        native.exec('COMMIT');
      } catch (error) {
        native.exec('ROLLBACK');
        throw error;
      }
    },
  };
}

const MIGRATION_6 = migrations[5];

/** Applies migrations 1-5 so the database sits at the pre-migration-6 schema. */
function upToVersion5(native: TestDatabase) {
  applyMigrations(asMigrationDb(native), migrations.slice(0, 5));
}

function seedVehicle(native: TestDatabase, odometerKm = 165550) {
  native.exec(
    `INSERT INTO vehicles (
      vehicle_type, make, model, year, engine, fuel_type, odometer_km,
      created_at, updated_at
    ) VALUES ('car', 'Seat', 'Ibiza', 1996, '1.4', 'petrol', ${odometerKm},
      '2026-12-01', '2026-12-01')`,
  );
}

function seedOilRecord(
  native: TestDatabase,
  detail?: { oilType?: string; oilFilter?: string; liters?: number },
): number {
  const result = native
    .prepare(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, odometer_km, created_at, updated_at
      ) VALUES (1, 'oil', '2026-12-20', 165400, '2026-12-20', '2026-12-20')`,
    )
    .run();
  const recordId = Number(result.lastInsertRowid);
  if (detail) {
    native
      .prepare(
        `INSERT INTO maintenance_oil_details (record_id, oil_type, oil_filter, liters)
         VALUES (?, ?, ?, ?)`,
      )
      .run(recordId, detail.oilType ?? null, detail.oilFilter ?? null, detail.liters ?? null);
  }
  return recordId;
}

describe('migration 006 add_oil_filter_included — real SQLite', () => {
  it('adds a nullable column that accepts NULL, 0 and 1', () => {
    const native = open();
    upToVersion5(native);
    applyMigrations(asMigrationDb(native), migrations);

    seedVehicle(native);
    const a = seedOilRecord(native);
    const insert = native.prepare(
      `INSERT INTO maintenance_oil_details (record_id, oil_filter_included) VALUES (?, ?)`,
    );
    insert.run(a, null);
    insert.run(seedOilRecord(native), 0);
    insert.run(seedOilRecord(native), 1);

    const rows = native
      .prepare(`SELECT oil_filter_included FROM maintenance_oil_details ORDER BY record_id`)
      .all();
    expect(rows.map((r) => r.oil_filter_included)).toEqual([null, 0, 1]);
    expect(a).toBe(1);
  });

  it.each([[2], [-1], ['yes']])('rejects %s via CHECK', (value) => {
    const native = open();
    upToVersion5(native);
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);
    const recordId = seedOilRecord(native, {});

    expect(() =>
      native
        .prepare(`UPDATE maintenance_oil_details SET oil_filter_included = ? WHERE record_id = ?`)
        .run(value, recordId),
    ).toThrow();
  });

  it('keeps pre-existing detail rows intact with oil_filter_included NULL', () => {
    const native = open();
    upToVersion5(native);
    seedVehicle(native);
    const recordId = seedOilRecord(native, {
      oilType: '5W-30',
      oilFilter: 'Bosch P7157',
      liters: 4.5,
    });
    applyMigrations(asMigrationDb(native), migrations);

    const row = native
      .prepare(`SELECT * FROM maintenance_oil_details WHERE record_id = ?`)
      .get(recordId);
    expect(row).toMatchObject({
      oil_type: '5W-30',
      oil_filter: 'Bosch P7157',
      liters: 4.5,
      oil_filter_included: null,
    });
    expect(native.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 18 });
  });

  it('a failing migration rolls back and leaves user_version at 5', () => {
    const native = open();
    upToVersion5(native);

    const broken = [{ ...MIGRATION_6, statements: ['THIS IS NOT SQL'] }];
    expect(() => applyMigrations(asMigrationDb(native), broken)).toThrow(
      'Migration 6 (add_oil_filter_included) failed',
    );
    expect(native.prepare('PRAGMA user_version').get()).toMatchObject({ user_version: 5 });
    expect(() =>
      native.prepare('SELECT oil_filter_included FROM maintenance_oil_details'),
    ).toThrow();
  });
});

describe('vehicle odometer sync — real SQLite', () => {
  const base: NewMaintenanceRecord = {
    vehicleId: 1,
    category: 'oil',
    performedAt: '2026-12-26',
    odometerKm: 190000,
    cost: null,
    provider: null,
    notes: null,
    oil: { oilType: '10W40', oilFilter: null, oilFilterIncluded: true, liters: 3.5 },
  };

  function vehicleOdometer(native: TestDatabase): number {
    return native.prepare('SELECT odometer_km FROM vehicles WHERE id = 1').get()!
      .odometer_km as number;
  }

  it('create at 190000 advances a vehicle at 165550', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    createMaintenanceRecord(asMaintenanceDb(native), base);
    expect(vehicleOdometer(native)).toBe(190000);
  });

  it('create with a lower odometer never moves the vehicle backwards', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    createMaintenanceRecord(asMaintenanceDb(native), { ...base, odometerKm: 45000 });
    expect(vehicleOdometer(native)).toBe(165550);

    createMaintenanceRecord(asMaintenanceDb(native), { ...base, odometerKm: null });
    expect(vehicleOdometer(native)).toBe(165550);
  });

  it('update to a higher odometer advances the vehicle', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);
    const recordId = seedOilRecord(native);

    updateMaintenanceRecord(asMaintenanceDb(native), recordId, { ...base, odometerKm: 190000 });
    expect(vehicleOdometer(native)).toBe(190000);
  });

  it('update to a lower odometer never moves the vehicle backwards', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native, 190000);
    const recordId = seedOilRecord(native);

    updateMaintenanceRecord(asMaintenanceDb(native), recordId, { ...base, odometerKm: 45000 });
    expect(vehicleOdometer(native)).toBe(190000);
  });

  it('a failing vehicle update rolls back the whole create', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    const failing = asMaintenanceDb(native, (sql) => {
      if (sql.includes('UPDATE vehicles')) throw new Error('vehicle write failed');
    });
    expect(() => createMaintenanceRecord(failing, base)).toThrow('vehicle write failed');
    expect(native.prepare('SELECT COUNT(*) AS n FROM maintenance_records').get()).toMatchObject({
      n: 0,
    });
    expect(native.prepare('SELECT COUNT(*) AS n FROM maintenance_oil_details').get()).toMatchObject(
      { n: 0 },
    );
    expect(vehicleOdometer(native)).toBe(165550);
  });

  it('a failing vehicle update rolls back the whole update', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);
    const recordId = seedOilRecord(native, { oilType: '5W-30' });

    const failing = asMaintenanceDb(native, (sql) => {
      if (sql.includes('UPDATE vehicles')) throw new Error('vehicle write failed');
    });
    expect(() =>
      updateMaintenanceRecord(failing, recordId, { ...base, odometerKm: 190000, cost: 60 }),
    ).toThrow('vehicle write failed');

    const row = native
      .prepare('SELECT performed_at, cost FROM maintenance_records WHERE id = ?')
      .get(recordId);
    expect(row).toMatchObject({ performed_at: '2026-12-20', cost: null });
    expect(
      native
        .prepare('SELECT oil_type FROM maintenance_oil_details WHERE record_id = ?')
        .get(recordId),
    ).toMatchObject({ oil_type: '5W-30' });
    expect(vehicleOdometer(native)).toBe(165550);
  });

  it('persists oil_filter_included verbatim through the repository', () => {
    const native = open();
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    const created = createMaintenanceRecord(asMaintenanceDb(native), base);
    expect(created.oil?.oilFilterIncluded).toBe(true);
    expect(
      native
        .prepare('SELECT oil_filter_included FROM maintenance_oil_details WHERE record_id = ?')
        .get(created.id),
    ).toMatchObject({ oil_filter_included: 1 });
  });
});
