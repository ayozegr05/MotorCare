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

const MIGRATION_5 = migrations[4];

/** Applies migrations 1-4 so the database sits at the pre-migration-5 schema. */
function upToVersion4(native: TestDatabase) {
  applyMigrations(asMigrationDb(native), migrations.slice(0, 4));
}

function seedVehicleAndRecord(native: TestDatabase): number {
  native.exec(
    `INSERT INTO vehicles (
      vehicle_type, make, model, year, engine, fuel_type, odometer_km,
      created_at, updated_at
    ) VALUES ('car', 'Seat', 'Ibiza', 1996, '1.4', 'petrol', 165550,
      '2026-12-01', '2026-12-01')`,
  );
  const result = native
    .prepare(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, odometer_km, cost, provider,
        notes, created_at, updated_at
      ) VALUES (1, 'parts', '2026-12-20', 165400, 42, 'Taller Norte',
        'Alternator belt', '2026-12-20', '2026-12-20')`,
    )
    .run();
  return Number(result.lastInsertRowid);
}

describe('migration 005 add_maintenance_at_workshop — real SQLite', () => {
  it('adds a nullable column that accepts NULL, 0 and 1', () => {
    const native = open();
    upToVersion4(native);
    applyMigrations(asMigrationDb(native), migrations);

    native.exec(
      `INSERT INTO vehicles (
        vehicle_type, make, model, year, engine, fuel_type, odometer_km,
        created_at, updated_at
      ) VALUES ('car', 'Seat', 'Ibiza', 1996, '1.4', 'petrol', 165550,
        '2026-12-01', '2026-12-01')`,
    );
    const insert = native.prepare(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, at_workshop, created_at, updated_at
      ) VALUES (1, 'parts', '2026-12-21', ?, '2026-12-21', '2026-12-21')`,
    );

    expect(() => insert.run(null)).not.toThrow();
    expect(() => insert.run(0)).not.toThrow();
    expect(() => insert.run(1)).not.toThrow();
  });

  it.each([2, -1, 'yes'])('rejects at_workshop = %p', (value) => {
    const native = open();
    upToVersion4(native);
    applyMigrations(asMigrationDb(native), migrations);
    native.exec(
      `INSERT INTO vehicles (
        vehicle_type, make, model, year, engine, fuel_type, odometer_km,
        created_at, updated_at
      ) VALUES ('car', 'Seat', 'Ibiza', 1996, '1.4', 'petrol', 165550,
        '2026-12-01', '2026-12-01')`,
    );

    expect(() =>
      native
        .prepare(
          `INSERT INTO maintenance_records (
            vehicle_id, category, performed_at, at_workshop, created_at, updated_at
          ) VALUES (1, 'parts', '2026-12-21', ?, '2026-12-21', '2026-12-21')`,
        )
        .run(value),
    ).toThrow(/CHECK constraint failed/);
  });

  it('keeps pre-existing rows intact with at_workshop NULL', () => {
    const native = open();
    upToVersion4(native);
    const recordId = seedVehicleAndRecord(native);

    applyMigrations(asMigrationDb(native), migrations);

    const row = native
      .prepare(
        `SELECT category, odometer_km, cost, provider, notes, at_workshop
         FROM maintenance_records WHERE id = ?`,
      )
      .get(recordId);
    expect(row).toEqual({
      category: 'parts',
      odometer_km: 165400,
      cost: 42,
      provider: 'Taller Norte',
      notes: 'Alternator belt',
      at_workshop: null,
    });
  });

  it('bumps user_version to the latest applied migration', () => {
    const native = open();
    upToVersion4(native);
    applyMigrations(asMigrationDb(native), migrations);

    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 13 });
  });

  it('rolls back to version 4 when the ALTER fails', () => {
    const native = open();
    upToVersion4(native);
    // Force the ALTER to fail: the column already exists.
    native.exec('ALTER TABLE maintenance_records ADD COLUMN at_workshop INTEGER');

    expect(() => applyMigrations(asMigrationDb(native), [MIGRATION_5])).toThrow(
      'Migration 5 (add_maintenance_at_workshop) failed',
    );
    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 4 });
  });
});
