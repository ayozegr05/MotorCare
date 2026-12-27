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

describe('vehicle_oil_maintenance migration (id 4)', () => {
  it('is registered as the fourth append-only migration', () => {
    expect(migrations[3].id).toBe(4);
    expect(migrations[3].name).toBe('create_vehicle_oil_maintenance');
  });

  it('creates a 1:1 config table linked to vehicles', () => {
    const { db, calls } = createFakeDb(3);

    applyMigrations(db, migrations);

    const createTable = calls.find((sql) => sql.includes('CREATE TABLE vehicle_oil_maintenance'));
    expect(createTable).toBeDefined();
    // vehicle_id is the primary key — one config row per vehicle at most.
    expect(createTable).toContain('vehicle_id INTEGER PRIMARY KEY');
    expect(createTable).toContain('REFERENCES vehicles (id)');
    expect(createTable).toContain('ON DELETE CASCADE');
    // All four intervals optional; configured values must be positive.
    expect(createTable).toContain('oil_change_km REAL CHECK');
    expect(createTable).toContain('oil_change_days INTEGER CHECK');
    expect(createTable).toContain('level_check_km REAL CHECK');
    expect(createTable).toContain('level_check_days INTEGER CHECK');
  });

  it('bumps user_version inside the same transaction as the schema change', () => {
    const { db, calls } = createFakeDb(3);

    applyMigrations(db, migrations);

    const pragma = calls.indexOf('PRAGMA user_version = 4');
    expect(pragma).toBeGreaterThan(calls.lastIndexOf('BEGIN', pragma - 1));
    expect(calls.indexOf('COMMIT', pragma)).toBeGreaterThan(pragma);
  });

  it('rolls back migration 4 when a statement fails, leaving version 3 applied', () => {
    const { db, calls } = createFakeDb(0, 'CREATE TABLE vehicle_oil_maintenance');

    expect(() => applyMigrations(db, migrations)).toThrow(
      'Migration 4 (create_vehicle_oil_maintenance) failed',
    );
    // Migrations 1–3 committed normally; migration 4 rolled back atomically.
    expect(calls).toContain('PRAGMA user_version = 3');
    expect(calls).not.toContain('PRAGMA user_version = 4');
    const lastBegin = calls.lastIndexOf('BEGIN');
    expect(calls[calls.length - 1]).toBe('ROLLBACK');
    expect(calls.indexOf('ROLLBACK')).toBeGreaterThan(lastBegin);
  });
});
