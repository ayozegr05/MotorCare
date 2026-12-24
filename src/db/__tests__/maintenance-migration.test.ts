import { describe, expect, it } from '@jest/globals';

import { applyMigrations, migrations, type MigrationDatabase } from '@/db/migrations';

function createFakeDb(version = 0, failOn = 'NEVER') {
  const calls: string[] = [];
  const db: MigrationDatabase = {
    execSync(sql: string) {
      calls.push(sql);
      if (sql.includes(failOn)) {
        throw new Error('simulated failure');
      }
    },
    getFirstSync() {
      return { user_version: version } as never;
    },
  };
  return { db, calls };
}

describe('maintenance_records migration (id 2)', () => {
  it('is registered as the second append-only migration', () => {
    expect(migrations[1].id).toBe(2);
    expect(migrations[1].name).toBe('create_maintenance_records');
  });

  it('creates the maintenance_records table with constraints and indexes', () => {
    const { db, calls } = createFakeDb(1);

    applyMigrations(db, migrations);

    const createTable = calls.find((sql) => sql.includes('CREATE TABLE maintenance_records'));
    expect(createTable).toBeDefined();
    // Primary key and foreign key to the owning vehicle.
    expect(createTable).toContain('id INTEGER PRIMARY KEY AUTOINCREMENT');
    expect(createTable).toContain('REFERENCES vehicles (id)');
    // Category restricted to the approved set.
    expect(createTable).toContain(
      "category IN ('oil', 'brakes', 'tires', 'parts', 'inspection', 'other')",
    );
    // Date of the maintenance is mandatory, ISO-8601 text.
    expect(createTable).toContain('performed_at TEXT NOT NULL');
    // Odometer and cost are nullable but never negative.
    expect(createTable).toContain('odometer_km REAL CHECK');
    expect(createTable).toContain('cost REAL CHECK');
    // Audit timestamps.
    expect(createTable).toContain('created_at TEXT NOT NULL');
    expect(createTable).toContain('updated_at TEXT NOT NULL');
    // Indexes for per-vehicle listing and chronological queries.
    expect(calls.some((sql) => sql.includes('idx_maintenance_records_vehicle_id'))).toBe(true);
    expect(calls.some((sql) => sql.includes('idx_maintenance_records_performed_at'))).toBe(true);
  });

  it('bumps user_version inside the same transaction as the schema change', () => {
    const { db, calls } = createFakeDb(1);

    applyMigrations(db, migrations);

    const pragma = calls.indexOf('PRAGMA user_version = 2');
    expect(pragma).toBeGreaterThan(calls.lastIndexOf('BEGIN', pragma - 1));
    expect(calls.indexOf('COMMIT', pragma)).toBeGreaterThan(pragma);
  });

  it('rolls back migration 2 when a statement fails, leaving version 1 applied', () => {
    const { db, calls } = createFakeDb(0, 'CREATE TABLE maintenance_records');

    expect(() => applyMigrations(db, migrations)).toThrow(
      'Migration 2 (create_maintenance_records) failed',
    );
    // Migration 1 committed normally; migration 2 rolled back atomically.
    expect(calls).toContain('PRAGMA user_version = 1');
    expect(calls).not.toContain('PRAGMA user_version = 2');
    const secondBegin = calls.lastIndexOf('BEGIN');
    expect(calls[calls.length - 1]).toBe('ROLLBACK');
    expect(calls.indexOf('ROLLBACK')).toBeGreaterThan(secondBegin);
  });
});
