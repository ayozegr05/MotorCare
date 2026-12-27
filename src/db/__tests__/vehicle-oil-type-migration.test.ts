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

describe('vehicle_oil_maintenance oil_type migration (id 7)', () => {
  it('is registered as the seventh append-only migration', () => {
    expect(migrations[6].id).toBe(7);
    expect(migrations[6].name).toBe('add_vehicle_oil_type');
  });

  it('adds a nullable oil_type column to vehicle_oil_maintenance', () => {
    const { db, calls } = createFakeDb(6);

    applyMigrations(db, migrations);

    const alter = calls.find((sql) => sql.includes('ALTER TABLE vehicle_oil_maintenance'));
    expect(alter).toBeDefined();
    expect(alter).toContain('ADD COLUMN oil_type TEXT');
  });

  it('bumps user_version inside the same transaction as the schema change', () => {
    const { db, calls } = createFakeDb(6);

    applyMigrations(db, migrations);

    const versionIndex = calls.indexOf('PRAGMA user_version = 7');
    expect(versionIndex).toBeGreaterThan(calls.lastIndexOf('BEGIN', versionIndex));
    expect(calls.indexOf('COMMIT', versionIndex)).toBeGreaterThan(versionIndex);
  });

  it('rolls back migration 7 when the ALTER fails, leaving version 6 applied', () => {
    const { db, calls } = createFakeDb(6, 'ALTER TABLE vehicle_oil_maintenance');

    expect(() => applyMigrations(db, migrations)).toThrow(
      'Migration 7 (add_vehicle_oil_type) failed',
    );
    expect(calls).not.toContain('PRAGMA user_version = 7');
    expect(calls[calls.length - 1]).toBe('ROLLBACK');
  });
});
