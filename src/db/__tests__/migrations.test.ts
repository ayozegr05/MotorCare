import { describe, expect, it } from '@jest/globals';

import { applyMigrations, type Migration, type MigrationDatabase } from '@/db/migrations';

function createFakeDb(version = 0, failOn = 'FAIL') {
  const calls: string[] = [];
  const db: MigrationDatabase = {
    execSync(sql: string) {
      calls.push(sql);
      if (sql === failOn) {
        throw new Error('simulated failure');
      }
    },
    getFirstSync() {
      return { user_version: version } as never;
    },
  };
  return { db, calls };
}

function makeMigrations(...ids: number[]): Migration[] {
  return ids.map((id) => ({ id, name: `migration_${id}`, statements: [`SQL_${id}`] }));
}

describe('applyMigrations', () => {
  it('applies pending migrations in id order and bumps user_version', () => {
    const { db, calls } = createFakeDb(0);

    applyMigrations(db, makeMigrations(2, 1));

    expect(calls).toEqual([
      'BEGIN',
      'SQL_1',
      'PRAGMA user_version = 1',
      'COMMIT',
      'BEGIN',
      'SQL_2',
      'PRAGMA user_version = 2',
      'COMMIT',
    ]);
  });

  it('skips migrations already applied', () => {
    const { db, calls } = createFakeDb(1);

    applyMigrations(db, makeMigrations(1, 2));

    expect(calls).not.toContain('SQL_1');
    expect(calls).toContain('SQL_2');
  });

  it('rolls back and rethrows when a statement fails', () => {
    const { db, calls } = createFakeDb(0);
    const broken: Migration[] = [{ id: 1, name: 'broken', statements: ['FAIL'] }];

    expect(() => applyMigrations(db, broken)).toThrow('Migration 1 (broken) failed');
    expect(calls).toEqual(['BEGIN', 'FAIL', 'ROLLBACK']);
  });

  it('rolls back without COMMIT when the user_version bump fails', () => {
    const { db, calls } = createFakeDb(0, 'PRAGMA user_version = 1');
    const broken: Migration[] = [{ id: 1, name: 'version_bump', statements: ['SQL_1'] }];

    expect(() => applyMigrations(db, broken)).toThrow('Migration 1 (version_bump) failed');
    expect(calls).toEqual(['BEGIN', 'SQL_1', 'PRAGMA user_version = 1', 'ROLLBACK']);
    expect(calls).not.toContain('COMMIT');
  });
});
