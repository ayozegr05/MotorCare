import { afterEach, describe, expect, it, jest } from '@jest/globals';

interface TestStatement {
  run(...params: unknown[]): { lastInsertRowid: number | bigint };
  get(...params: unknown[]): Record<string, unknown> | undefined;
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
  DatabaseSync: new (
    path: string,
    options: { enableForeignKeyConstraints: boolean },
  ) => TestDatabase;
};

const mockOpenDatabaseSync = jest.fn();

jest.mock('expo-sqlite', () => ({
  openDatabaseSync: (name: string) => mockOpenDatabaseSync(name),
}));

let nativeDatabase: TestDatabase | null = null;

afterEach(() => {
  nativeDatabase?.close();
  nativeDatabase = null;
  mockOpenDatabaseSync.mockReset();
});

describe('database foreign key enforcement', () => {
  it('rejects orphan maintenance records and cascades physical vehicle deletes', () => {
    mockOpenDatabaseSync.mockImplementation(() => {
      nativeDatabase = new DatabaseSync(':memory:', { enableForeignKeyConstraints: false });
      return {
        execSync: (sql: string) => nativeDatabase?.exec(sql),
        getFirstSync: <T>(sql: string) =>
          (nativeDatabase?.prepare(sql).get() as T | undefined) ?? null,
        closeSync: () => nativeDatabase?.close(),
      };
    });
    // Load the app connection module after installing the SQLite test factory.
    // eslint-disable-next-line @typescript-eslint/no-require-imports -- isolates the mocked Expo connection
    const { getDatabase } = require('@/db/database') as typeof import('@/db/database');

    getDatabase();
    const db = nativeDatabase;
    if (!db) throw new Error('Expected the in-memory SQLite connection to open');

    expect(db.prepare('PRAGMA foreign_keys').get()).toEqual({ foreign_keys: 1 });
    expect(db.prepare('PRAGMA user_version').get()).toEqual({ user_version: 18 });

    const insertMaintenance = db.prepare(`
      INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, created_at, updated_at
      ) VALUES (?, 'oil', '2026-12-22', '2026-12-22', '2026-12-22')
    `);
    expect(() => insertMaintenance.run(999)).toThrow(/FOREIGN KEY constraint failed/);

    const vehicle = db
      .prepare(
        `
      INSERT INTO vehicles (
        vehicle_type, make, model, year, engine, fuel_type, odometer_km,
        created_at, updated_at
      ) VALUES ('car', 'Test', 'Vehicle', 2020, '1.0', 'petrol', 1000, '2026-12-22', '2026-12-22')
    `,
      )
      .run();
    const vehicleId = Number(vehicle.lastInsertRowid);
    const maintenance = insertMaintenance.run(vehicleId);
    const recordId = Number(maintenance.lastInsertRowid);
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM maintenance_records WHERE vehicle_id = ?')
        .get(vehicleId),
    ).toEqual({ count: 1 });

    // Oil details are bound to the record: deleting the record cascades.
    db.prepare(
      `INSERT INTO maintenance_oil_details (record_id, oil_type, oil_filter, liters)
       VALUES (?, '5W-30', 'Bosch P7157', 4.5)`,
    ).run(recordId);
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM maintenance_oil_details WHERE record_id = ?')
        .get(recordId),
    ).toEqual({ count: 1 });

    db.prepare('DELETE FROM maintenance_records WHERE id = ?').run(recordId);
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM maintenance_oil_details WHERE record_id = ?')
        .get(recordId),
    ).toEqual({ count: 0 });

    // Oil intervals are bound to the vehicle: deleting it cascades too.
    db.prepare(
      `INSERT INTO vehicle_oil_maintenance (
        vehicle_id, oil_change_km, oil_change_days, updated_at
      ) VALUES (?, 15000, 365, '2026-12-22')`,
    ).run(vehicleId);
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM vehicle_oil_maintenance WHERE vehicle_id = ?')
        .get(vehicleId),
    ).toEqual({ count: 1 });

    // And deleting the vehicle still cascades to its maintenance records.
    insertMaintenance.run(vehicleId);
    db.prepare('DELETE FROM vehicles WHERE id = ?').run(vehicleId);
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM maintenance_records WHERE vehicle_id = ?')
        .get(vehicleId),
    ).toEqual({ count: 0 });
    expect(
      db
        .prepare('SELECT COUNT(*) AS count FROM vehicle_oil_maintenance WHERE vehicle_id = ?')
        .get(vehicleId),
    ).toEqual({ count: 0 });
  });
});
