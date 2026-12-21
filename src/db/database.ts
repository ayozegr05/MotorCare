import * as SQLite from 'expo-sqlite';

import { runMigrations } from '@/db/migrations';

const DATABASE_NAME = 'motorcare.db';

let database: SQLite.SQLiteDatabase | null = null;

/**
 * Lazily opened local database. Opening is deferred until the first feature
 * actually needs persistence so app start-up and tests never pay the cost.
 * Pending migrations run once, on first access.
 */
export function getDatabase(): SQLite.SQLiteDatabase {
  if (!database) {
    database = SQLite.openDatabaseSync(DATABASE_NAME);
    runMigrations(database);
  }
  return database;
}
