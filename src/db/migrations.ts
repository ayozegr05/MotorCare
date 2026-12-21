/**
 * SQLite migration runner.
 *
 * Schema versioning uses SQLite's built-in `PRAGMA user_version`. Each
 * migration runs in its own transaction and `user_version` is updated inside
 * that transaction before `COMMIT`, so a version bump can never be separated
 * from the schema change it describes.
 *
 * Migrations are append-only: never edit an already-shipped migration, add a
 * new one with the next id instead.
 */

/** Minimal subset of the expo-sqlite API the runner needs (keeps it testable). */
export interface MigrationDatabase {
  execSync(sql: string): void;
  getFirstSync<T>(sql: string): T | null;
}

export interface Migration {
  /** Monotonically increasing version, starting at 1. */
  id: number;
  /** Short snake_case description, e.g. 'create_vehicles'. */
  name: string;
  /** SQL statements executed in order inside one transaction. */
  statements: string[];
}

/**
 * Ordered list of schema migrations. Empty in Phase 0 — the first domain
 * tables (vehicles) arrive with Phase 1.
 */
export const migrations: Migration[] = [];

export function currentSchemaVersion(db: MigrationDatabase): number {
  return db.getFirstSync<{ user_version: number }>('PRAGMA user_version')?.user_version ?? 0;
}

/** Apply every pending migration in id order. */
export function runMigrations(db: MigrationDatabase): void {
  applyMigrations(db, migrations);
}

/** Core runner, parameterized so it can be unit-tested without the registry. */
export function applyMigrations(db: MigrationDatabase, all: Migration[]): void {
  const appliedVersion = currentSchemaVersion(db);
  const pending = all.filter((m) => m.id > appliedVersion).sort((a, b) => a.id - b.id);

  for (const migration of pending) {
    db.execSync('BEGIN');
    try {
      for (const statement of migration.statements) {
        db.execSync(statement);
      }
      db.execSync(`PRAGMA user_version = ${migration.id}`);
      db.execSync('COMMIT');
    } catch (error) {
      db.execSync('ROLLBACK');
      throw new Error(`Migration ${migration.id} (${migration.name}) failed`, { cause: error });
    }
  }
}
