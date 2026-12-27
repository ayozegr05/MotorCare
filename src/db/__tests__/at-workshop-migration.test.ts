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

describe('at_workshop migration (id 5)', () => {
  it('is registered as the fifth append-only migration', () => {
    expect(migrations[4].id).toBe(5);
    expect(migrations[4].name).toBe('add_maintenance_at_workshop');
  });

  it('adds the nullable at_workshop column to maintenance_records', () => {
    const { db, calls } = createFakeDb(4);

    applyMigrations(db, migrations);

    const alter = calls.find((sql) => sql.includes('ALTER TABLE maintenance_records'));
    expect(alter).toBeDefined();
    expect(alter).toContain('at_workshop INTEGER');
    // Boolean as 0/1, NULL allowed for pre-existing rows and non-parts.
    expect(alter).toContain('at_workshop IN (0, 1)');
  });

  it('bumps user_version inside the same transaction as the schema change', () => {
    const { db, calls } = createFakeDb(4);

    applyMigrations(db, migrations);

    const pragma = calls.indexOf('PRAGMA user_version = 5');
    expect(pragma).toBeGreaterThan(calls.lastIndexOf('BEGIN', pragma - 1));
    expect(calls.indexOf('COMMIT', pragma)).toBeGreaterThan(pragma);
  });

  it('rolls back migration 5 when the ALTER fails, leaving version 4 applied', () => {
    const { db, calls } = createFakeDb(4, 'ALTER TABLE maintenance_records');

    expect(() => applyMigrations(db, migrations)).toThrow(
      'Migration 5 (add_maintenance_at_workshop) failed',
    );
    // The version pragma never runs: the ALTER failed before it, inside the
    // same transaction, so user_version stays at the last applied level.
    expect(calls).not.toContain('PRAGMA user_version = 5');
    const lastBegin = calls.lastIndexOf('BEGIN');
    expect(calls[calls.length - 1]).toBe('ROLLBACK');
    expect(calls.indexOf('ROLLBACK')).toBeGreaterThan(lastBegin);
  });
});
