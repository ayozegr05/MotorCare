import { afterEach, describe, expect, it } from '@jest/globals';

import { applyMigrations, migrations } from '@/db/migrations';
import type { MaintenanceDatabase } from '@/features/maintenance/repository';
import { createVehicleWithOilConfig } from '@/features/vehicles/create-vehicle';
import type { NewVehicle } from '@/features/vehicles/types';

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
  applyMigrations(asMigrationDb(db), migrations);
  return db;
}

function asMigrationDb(native: TestDatabase) {
  return {
    execSync: (sql: string) => native.exec(sql),
    getFirstSync: <T>(sql: string) => (native.prepare(sql).get() as T | undefined) ?? null,
  };
}

/** MaintenanceDatabase shim over node:sqlite; `onRun` can intercept a statement to force a failure. */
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

const vehicleData: NewVehicle = {
  vehicleType: 'car',
  make: 'Seat',
  model: 'Ibiza',
  year: 1996,
  engine: '1.4',
  fuelType: 'petrol',
  odometerKm: 165550,
  preferredDistanceUnit: 'km',
  photoUri: null,
  notes: null,
};

const oilConfig = {
  oilType: '10W-40',
  oilChangeKm: 10000,
  oilChangeDays: 180,
  levelCheckKm: null,
  levelCheckDays: 30,
};

const emptyOilConfig = {
  oilType: null,
  oilChangeKm: null,
  oilChangeDays: null,
  levelCheckKm: null,
  levelCheckDays: null,
};

describe('createVehicleWithOilConfig', () => {
  it('creates the vehicle and its oil config in one transaction', () => {
    const native = open();
    const created = createVehicleWithOilConfig(asMaintenanceDb(native), vehicleData, oilConfig);

    expect(created.id).toBeGreaterThan(0);
    const config = native
      .prepare('SELECT * FROM vehicle_oil_maintenance WHERE vehicle_id = ?')
      .get(created.id);
    expect(config).toMatchObject({
      oil_type: '10W-40',
      oil_change_km: 10000,
      oil_change_days: 180,
      level_check_km: null,
      level_check_days: 30,
    });
  });

  it('creates no config row when every interval is null', () => {
    const native = open();
    const created = createVehicleWithOilConfig(
      asMaintenanceDb(native),
      vehicleData,
      emptyOilConfig,
    );

    expect(created.id).toBeGreaterThan(0);
    expect(
      native
        .prepare('SELECT COUNT(*) AS n FROM vehicle_oil_maintenance WHERE vehicle_id = ?')
        .get(created.id),
    ).toEqual({ n: 0 });
  });

  it('rolls back the vehicle insert when the config write fails', () => {
    const native = open();
    const failingDb = asMaintenanceDb(native, (sql) => {
      if (sql.includes('vehicle_oil_maintenance')) {
        throw new Error('simulated config failure');
      }
    });

    expect(() => createVehicleWithOilConfig(failingDb, vehicleData, oilConfig)).toThrow(
      'simulated config failure',
    );
    // No silent partial creation: the vehicle row is gone too.
    expect(native.prepare('SELECT COUNT(*) AS n FROM vehicles').get()).toEqual({ n: 0 });
    expect(native.prepare('SELECT COUNT(*) AS n FROM vehicle_oil_maintenance').get()).toEqual({
      n: 0,
    });
  });
});
