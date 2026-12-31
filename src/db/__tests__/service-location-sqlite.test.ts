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

const MIGRATION_10 = migrations[9];

/** Applies migrations 1-9 so the database sits at the pre-migration-10 schema. */
function upToVersion9(native: TestDatabase) {
  applyMigrations(asMigrationDb(native), migrations.slice(0, 9));
}

function seedVehicle(native: TestDatabase) {
  native.exec(
    `INSERT INTO vehicles (
      vehicle_type, make, model, year, engine, fuel_type, odometer_km,
      created_at, updated_at
    ) VALUES ('car', 'Seat', 'Ibiza', 1996, '1.4', 'petrol', 165550,
      '2026-12-01', '2026-12-01')`,
  );
}

function seedRecord(native: TestDatabase, category: string, atWorkshop: number | null): number {
  const result = native
    .prepare(
      `INSERT INTO maintenance_records (
        vehicle_id, category, performed_at, at_workshop, created_at, updated_at
      ) VALUES (1, ?, '2026-12-20', ?, '2026-12-20', '2026-12-20')`,
    )
    .run(category, atWorkshop);
  return Number(result.lastInsertRowid);
}

function locationOf(native: TestDatabase, recordId: number): string {
  return native
    .prepare('SELECT service_location FROM maintenance_records WHERE id = ?')
    .get(recordId)?.service_location as string;
}

describe('migration 010 add_maintenance_service_location — real SQLite', () => {
  it('adds a NOT NULL column that defaults to unknown', () => {
    const native = open();
    upToVersion9(native);
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    const id = seedRecord(native, 'oil', null);
    expect(locationOf(native, id)).toBe('unknown');
  });

  it.each([2, -1, 'yes'])('rejects at_workshop = %p but accepts NULL/0/1 as before', () => {
    // The migration must not disturb the legacy column's CHECK constraint.
    const native = open();
    upToVersion9(native);
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    expect(() => seedRecord(native, 'parts', 2)).toThrow(/CHECK constraint failed/);
    expect(() => seedRecord(native, 'parts', 0)).not.toThrow();
    expect(() => seedRecord(native, 'parts', 1)).not.toThrow();
  });

  it.each(['own', 'workshop', 'unknown'])('accepts service_location = %p', (value) => {
    const native = open();
    upToVersion9(native);
    applyMigrations(asMigrationDb(native), migrations);
    seedVehicle(native);

    expect(() =>
      native
        .prepare(
          `INSERT INTO maintenance_records (
            vehicle_id, category, performed_at, service_location, created_at, updated_at
          ) VALUES (1, 'brakes', '2026-12-21', ?, '2026-12-21', '2026-12-21')`,
        )
        .run(value),
    ).not.toThrow();
  });

  it.each(['garage', 'taller', '', 'WORKSHOP'])(
    'rejects invalid service_location = %p via CHECK',
    (value) => {
      const native = open();
      upToVersion9(native);
      applyMigrations(asMigrationDb(native), migrations);
      seedVehicle(native);

      expect(() =>
        native
          .prepare(
            `INSERT INTO maintenance_records (
              vehicle_id, category, performed_at, service_location, created_at, updated_at
            ) VALUES (1, 'brakes', '2026-12-21', ?, '2026-12-21', '2026-12-21')`,
          )
          .run(value),
      ).toThrow(/CHECK constraint failed/);
    },
  );

  it('backfills parts + at_workshop=1 as workshop', () => {
    const native = open();
    upToVersion9(native);
    seedVehicle(native);
    const id = seedRecord(native, 'parts', 1);

    applyMigrations(asMigrationDb(native), migrations);

    expect(locationOf(native, id)).toBe('workshop');
  });

  it('backfills parts + at_workshop=0 as own', () => {
    const native = open();
    upToVersion9(native);
    seedVehicle(native);
    const id = seedRecord(native, 'parts', 0);

    applyMigrations(asMigrationDb(native), migrations);

    expect(locationOf(native, id)).toBe('own');
  });

  it('backfills parts + at_workshop=NULL as unknown', () => {
    const native = open();
    upToVersion9(native);
    seedVehicle(native);
    const id = seedRecord(native, 'parts', null);

    applyMigrations(asMigrationDb(native), migrations);

    expect(locationOf(native, id)).toBe('unknown');
  });

  it('backfills non-parts records as unknown — no information was ever stored', () => {
    const native = open();
    upToVersion9(native);
    seedVehicle(native);
    const oilId = seedRecord(native, 'oil', null);
    const brakesId = seedRecord(native, 'brakes', null);
    const tiresId = seedRecord(native, 'tires', null);
    const inspectionId = seedRecord(native, 'inspection', null);

    applyMigrations(asMigrationDb(native), migrations);

    expect(locationOf(native, oilId)).toBe('unknown');
    expect(locationOf(native, brakesId)).toBe('unknown');
    expect(locationOf(native, tiresId)).toBe('unknown');
    expect(locationOf(native, inspectionId)).toBe('unknown');
  });

  it('preserves all legacy rows — the backfill never drops or duplicates', () => {
    const native = open();
    upToVersion9(native);
    seedVehicle(native);
    seedRecord(native, 'parts', 1);
    seedRecord(native, 'parts', 0);
    seedRecord(native, 'parts', null);
    seedRecord(native, 'oil', null);
    seedRecord(native, 'brakes', 1); // stray legacy value — ignored for non-parts

    applyMigrations(asMigrationDb(native), migrations);

    const rows = native
      .prepare(`SELECT id, category, service_location FROM maintenance_records ORDER BY id`)
      .all();
    expect(rows).toEqual([
      { id: 1, category: 'parts', service_location: 'workshop' },
      { id: 2, category: 'parts', service_location: 'own' },
      { id: 3, category: 'parts', service_location: 'unknown' },
      { id: 4, category: 'oil', service_location: 'unknown' },
      { id: 5, category: 'brakes', service_location: 'unknown' },
    ]);
  });

  it('bumps user_version to 10 inside the migration transaction', () => {
    const native = open();
    upToVersion9(native);
    applyMigrations(asMigrationDb(native), migrations.slice(0, 10));

    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 10 });
  });

  it('rolls back migration 10 when the ALTER fails, leaving version 9 applied', () => {
    const native = open();
    upToVersion9(native);
    // Force the ALTER to fail: the column already exists.
    native.exec(`ALTER TABLE maintenance_records ADD COLUMN service_location TEXT`);

    expect(() => applyMigrations(asMigrationDb(native), [MIGRATION_10])).toThrow(
      'Migration 10 (add_maintenance_service_location) failed',
    );
    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 9 });
  });
});
