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

const MIGRATION_11 = migrations[10];

/** Applies migrations 1-11 so the database sits at the pre-migration-12 schema. */
function upToVersion11(native: TestDatabase) {
  applyMigrations(asMigrationDb(native), migrations.slice(0, 11));
}

/** Applies migrations 1-10 so the database sits at the pre-migration-11 schema. */
function upToVersion10(native: TestDatabase) {
  applyMigrations(asMigrationDb(native), migrations.slice(0, 10));
}

function seedVehicleAndRecord(native: TestDatabase, category = 'parts'): number {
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
        vehicle_id, category, performed_at, service_location, created_at, updated_at
      ) VALUES (1, ?, '2026-12-20', 'unknown', '2026-12-20', '2026-12-20')`,
    )
    .run(category);
  return Number(result.lastInsertRowid);
}

function seedDetail(native: TestDatabase, recordId: number, component: string, work: string) {
  native
    .prepare(
      `INSERT INTO maintenance_part_details (record_id, component, work)
       VALUES (?, ?, ?)`,
    )
    .run(recordId, component, work);
}

describe('migration 011 create_maintenance_part_details — real SQLite', () => {
  it('creates the table and bumps user_version to the latest migration', () => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);

    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 18 });
    expect(
      native
        .prepare(
          `SELECT name FROM sqlite_master
           WHERE type = 'table' AND name = 'maintenance_part_details'`,
        )
        .get()?.name,
    ).toBe('maintenance_part_details');
  });

  it('stores component + work for a parts record and reads them back', () => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);
    const recordId = seedVehicleAndRecord(native);

    seedDetail(native, recordId, 'battery', 'change');

    const row = native
      .prepare('SELECT component, work FROM maintenance_part_details WHERE record_id = ?')
      .get(recordId);
    expect(row).toEqual({ component: 'battery', work: 'change' });
  });

  it.each(['change', 'repair', 'inspection'])('accepts work = %p', (work) => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);
    const recordId = seedVehicleAndRecord(native);

    expect(() => seedDetail(native, recordId, 'alternator', work)).not.toThrow();
  });

  it.each(['change,repair', 'change,repair,inspection'])(
    'stores a multi-work comma-separated list verbatim (%p)',
    (work) => {
      const native = open();
      upToVersion10(native);
      applyMigrations(asMigrationDb(native), migrations);
      const recordId = seedVehicleAndRecord(native);

      seedDetail(native, recordId, 'alternator', work);

      expect(
        native
          .prepare('SELECT work FROM maintenance_part_details WHERE record_id = ?')
          .get(recordId)?.work,
      ).toBe(work);
    },
  );

  it('stores several component rows per record — the multi-select model', () => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);
    const recordId = seedVehicleAndRecord(native);

    seedDetail(native, recordId, 'sparkPlugs', 'change');
    seedDetail(native, recordId, 'cables', 'change');
    seedDetail(native, recordId, 'Alternador Bosch', 'change');

    const rows = native
      .prepare('SELECT component FROM maintenance_part_details WHERE record_id = ? ORDER BY rowid')
      .all(recordId);
    expect(rows.map((r) => r.component)).toEqual(['sparkPlugs', 'cables', 'Alternador Bosch']);
  });

  it('rejects a duplicate (record_id, component) pair via PRIMARY KEY', () => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);
    const recordId = seedVehicleAndRecord(native);
    seedDetail(native, recordId, 'battery', 'change');

    expect(() => seedDetail(native, recordId, 'battery', 'repair')).toThrow();
    expect(() => seedDetail(native, recordId, 'battery', 'change')).toThrow();
  });

  it('cascades the detail when the record is deleted', () => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);
    native.exec('PRAGMA foreign_keys = ON');
    const recordId = seedVehicleAndRecord(native);
    seedDetail(native, recordId, 'battery', 'change');

    native.prepare('DELETE FROM maintenance_records WHERE id = ?').run(recordId);

    expect(native.prepare('SELECT COUNT(*) AS n FROM maintenance_part_details').get()?.n).toBe(0);
  });

  it('keeps legacy parts records working with no detail row', () => {
    const native = open();
    upToVersion10(native);
    applyMigrations(asMigrationDb(native), migrations);
    const recordId = seedVehicleAndRecord(native);

    // A pre-parts-details record simply has no row — nothing to migrate.
    expect(
      native
        .prepare('SELECT COUNT(*) AS n FROM maintenance_part_details WHERE record_id = ?')
        .get(recordId)?.n,
    ).toBe(0);
    expect(
      native.prepare('SELECT category FROM maintenance_records WHERE id = ?').get(recordId)
        ?.category,
    ).toBe('parts');
  });

  it('rolls back migration 11 when the CREATE fails, leaving version 10 applied', () => {
    const native = open();
    upToVersion10(native);
    // Force the CREATE to fail: the table already exists.
    native.exec('CREATE TABLE maintenance_part_details (record_id INTEGER)');

    expect(() => applyMigrations(asMigrationDb(native), [MIGRATION_11])).toThrow(
      'Migration 11 (create_maintenance_part_details) failed',
    );
    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 10 });
  });
});

describe('migration 012 rebuild_maintenance_part_details_multi_component — real SQLite', () => {
  it('rebuilds the v11 single-row table into the (record_id, component) PK', () => {
    const native = open();
    upToVersion11(native);
    const recordId = seedVehicleAndRecord(native);
    seedDetail(native, recordId, 'battery', 'change');

    applyMigrations(asMigrationDb(native), migrations.slice(11));

    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 18 });
    // The pre-rebuild row survived…
    const rows = native
      .prepare('SELECT component, work FROM maintenance_part_details WHERE record_id = ?')
      .all(recordId);
    expect(rows).toEqual([{ component: 'battery', work: 'change' }]);
    // …and the new PK allows sibling components on the same record.
    seedDetail(native, recordId, 'cables', 'change');
    expect(
      native
        .prepare('SELECT COUNT(*) AS n FROM maintenance_part_details WHERE record_id = ?')
        .get(recordId)?.n,
    ).toBe(2);
  });

  it('drops rows with empty components that cannot satisfy the new PK', () => {
    const native = open();
    upToVersion11(native);
    const recordId = seedVehicleAndRecord(native);
    const otherRecordId = seedVehicleAndRecord(native);
    // Hand-written legacy row with a NULL component (impossible via the UI).
    native
      .prepare(
        'INSERT INTO maintenance_part_details (record_id, component, work) VALUES (?, NULL, ?)',
      )
      .run(otherRecordId, 'change');
    seedDetail(native, recordId, 'battery', 'change');

    applyMigrations(asMigrationDb(native), migrations.slice(11));

    const rows = native.prepare('SELECT record_id, component FROM maintenance_part_details').all();
    expect(rows).toEqual([{ record_id: recordId, component: 'battery' }]);
  });
});

describe('migration 013 rebuild_maintenance_part_details_multi_work — real SQLite', () => {
  /** Applies migrations 1-12 so the database sits at the pre-migration-13 schema. */
  function upToVersion12(native: TestDatabase) {
    applyMigrations(asMigrationDb(native), migrations.slice(0, 12));
  }

  it('rebuilds the v12 table dropping the single-work CHECK, rows preserved', () => {
    const native = open();
    upToVersion12(native);
    const recordId = seedVehicleAndRecord(native);
    seedDetail(native, recordId, 'battery', 'change');

    applyMigrations(asMigrationDb(native), migrations.slice(12));

    expect(native.prepare('PRAGMA user_version').get()).toEqual({ user_version: 18 });
    expect(
      native
        .prepare('SELECT component, work FROM maintenance_part_details WHERE record_id = ?')
        .get(recordId),
    ).toEqual({ component: 'battery', work: 'change' });
    // A comma-separated work list no longer trips a CHECK — and no CHECK
    // exists at all now (the value's meaning lives in the app layer).
    seedDetail(native, recordId, 'cables', 'change,inspection');
    expect(
      native
        .prepare('SELECT COUNT(*) AS n FROM maintenance_part_details WHERE record_id = ?')
        .get(recordId)?.n,
    ).toBe(2);
  });
});
