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

describe('maintenance_oil_details migration (id 3)', () => {
  it('is registered as the third append-only migration', () => {
    expect(migrations[2].id).toBe(3);
    expect(migrations[2].name).toBe('create_maintenance_oil_details');
  });

  it('creates a 1:1 detail table linked to maintenance_records', () => {
    const { db, calls } = createFakeDb(2);

    applyMigrations(db, migrations);

    const createTable = calls.find((sql) => sql.includes('CREATE TABLE maintenance_oil_details'));
    expect(createTable).toBeDefined();
    // record_id is the primary key — one detail row per record at most.
    expect(createTable).toContain('record_id INTEGER PRIMARY KEY');
    // Cascade: deleting the record removes its oil details.
    expect(createTable).toContain('REFERENCES maintenance_records (id)');
    expect(createTable).toContain('ON DELETE CASCADE');
    // Optional fields; liters nullable but never negative.
    expect(createTable).toContain('oil_type TEXT');
    expect(createTable).toContain('oil_filter TEXT');
    expect(createTable).toContain('liters REAL CHECK');
  });

  it('bumps user_version inside the same transaction as the schema change', () => {
    const { db, calls } = createFakeDb(2);

    applyMigrations(db, migrations);

    const versionIndex = calls.indexOf('PRAGMA user_version = 3');
    // The bump belongs to migration 3's own transaction, not the last one.
    expect(versionIndex).toBeGreaterThan(calls.lastIndexOf('BEGIN', versionIndex));
    expect(calls.indexOf('COMMIT', versionIndex)).toBeGreaterThan(versionIndex);
  });

  it('rolls back migration 3 when a statement fails, leaving version 2 applied', () => {
    const { db, calls } = createFakeDb(0, 'CREATE TABLE maintenance_oil_details');

    expect(() => applyMigrations(db, migrations)).toThrow(
      'Migration 3 (create_maintenance_oil_details) failed',
    );
    // Migrations 1 and 2 committed normally; migration 3 rolled back atomically.
    expect(calls).toContain('PRAGMA user_version = 2');
    expect(calls).not.toContain('PRAGMA user_version = 3');
    const lastBegin = calls.lastIndexOf('BEGIN');
    expect(calls[calls.length - 1]).toBe('ROLLBACK');
    expect(calls.indexOf('ROLLBACK')).toBeGreaterThan(lastBegin);
  });
});
