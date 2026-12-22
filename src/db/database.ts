import * as SQLite from 'expo-sqlite';

import { runMigrations } from '@/db/migrations';

const DATABASE_NAME = 'motorcare.db';

let database: SQLite.SQLiteDatabase | null = null;

/**
 * Lazily opened local database. Opening is deferred until the first feature
 * actually needs persistence so app start-up and tests never pay the cost.
 * Pending migrations run once, on first access.
 *
 * The connection is only cached after migrations succeed. If they fail the
 * handle is closed and a later call retries the whole initialization.
 */
export function getDatabase(): SQLite.SQLiteDatabase {
  if (!database) {
    const opened = SQLite.openDatabaseSync(DATABASE_NAME);
    try {
      opened.execSync('PRAGMA foreign_keys = ON');
      runMigrations(opened);
    } catch (error) {
      opened.closeSync();
      throw error;
    }
    database = opened;
  }
  return database;
}
