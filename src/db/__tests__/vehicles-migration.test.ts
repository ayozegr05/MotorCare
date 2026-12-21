import { describe, expect, it } from '@jest/globals';

import { applyMigrations, migrations, type MigrationDatabase } from '@/db/migrations';

function createFakeDb(version = 0) {
  const calls: string[] = [];
  const db: MigrationDatabase = {
    execSync(sql: string) {
      calls.push(sql);
    },
    getFirstSync() {
      return { user_version: version } as never;
    },
  };
  return { db, calls };
}

describe('vehicles migration (id 1)', () => {
  it('is registered as the first append-only migration', () => {
    expect(migrations[0].id).toBe(1);
    expect(migrations[0].name).toBe('create_vehicles');
  });

  it('creates the vehicles table through the atomic runner', () => {
    const { db, calls } = createFakeDb(0);

    applyMigrations(db, migrations);

    const createTable = calls.find((sql) => sql.includes('CREATE TABLE vehicles'));
    expect(createTable).toBeDefined();
    expect(createTable).toContain("vehicle_type IN ('car', 'motorcycle')");
    expect(createTable).toContain('odometer_km REAL NOT NULL CHECK (odometer_km >= 0)');
    expect(createTable).toContain('preferred_distance_unit');
    expect(createTable).toContain('archived_at');
    expect(createTable).toContain("'petrol', 'diesel', 'hybrid', 'electric', 'other', 'unknown'");
    expect(calls.some((sql) => sql.includes('idx_vehicles_archived_at'))).toBe(true);
    expect(calls.indexOf('PRAGMA user_version = 1')).toBeGreaterThan(calls.indexOf('BEGIN'));
    expect(calls.indexOf('COMMIT')).toBeGreaterThan(calls.indexOf('PRAGMA user_version = 1'));
  });
});
