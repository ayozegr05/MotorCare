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
 * Ordered list of schema migrations. Append-only: never edit an entry once it
 * has shipped.
 */
export const migrations: Migration[] = [
  {
    id: 1,
    name: 'create_vehicles',
    statements: [
      `CREATE TABLE vehicles (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_type TEXT NOT NULL CHECK (vehicle_type IN ('car', 'motorcycle')),
        make TEXT NOT NULL,
        model TEXT NOT NULL,
        year INTEGER NOT NULL CHECK (year BETWEEN 1886 AND 2100),
        engine TEXT NOT NULL,
        fuel_type TEXT NOT NULL CHECK (
          fuel_type IN ('petrol', 'diesel', 'hybrid', 'electric', 'other', 'unknown')
        ),
        odometer_km REAL NOT NULL CHECK (odometer_km >= 0),
        preferred_distance_unit TEXT NOT NULL DEFAULT 'km'
          CHECK (preferred_distance_unit IN ('km', 'mi')),
        photo_uri TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        archived_at TEXT
      )`,
      'CREATE INDEX idx_vehicles_archived_at ON vehicles (archived_at)',
    ],
  },
  {
    id: 2,
    name: 'create_maintenance_records',
    statements: [
      `CREATE TABLE maintenance_records (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
        category TEXT NOT NULL CHECK (
          category IN ('oil', 'brakes', 'tires', 'parts', 'inspection', 'other')
        ),
        performed_at TEXT NOT NULL,
        odometer_km REAL CHECK (odometer_km IS NULL OR odometer_km >= 0),
        cost REAL CHECK (cost IS NULL OR cost >= 0),
        provider TEXT,
        notes TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX idx_maintenance_records_vehicle_id
        ON maintenance_records (vehicle_id)`,
      `CREATE INDEX idx_maintenance_records_performed_at
        ON maintenance_records (performed_at)`,
    ],
  },
  {
    id: 3,
    name: 'create_maintenance_oil_details',
    statements: [
      `CREATE TABLE maintenance_oil_details (
        record_id INTEGER PRIMARY KEY REFERENCES maintenance_records (id)
          ON DELETE CASCADE,
        oil_type TEXT,
        oil_filter TEXT,
        liters REAL CHECK (liters IS NULL OR liters >= 0)
      )`,
    ],
  },
  {
    id: 4,
    name: 'create_vehicle_oil_maintenance',
    statements: [
      `CREATE TABLE vehicle_oil_maintenance (
        vehicle_id INTEGER PRIMARY KEY REFERENCES vehicles (id)
          ON DELETE CASCADE,
        oil_change_km REAL CHECK (oil_change_km IS NULL OR oil_change_km > 0),
        oil_change_days INTEGER CHECK (
          oil_change_days IS NULL OR oil_change_days > 0
        ),
        level_check_km REAL CHECK (
          level_check_km IS NULL OR level_check_km > 0
        ),
        level_check_days INTEGER CHECK (
          level_check_days IS NULL OR level_check_days > 0
        ),
        updated_at TEXT NOT NULL
      )`,
    ],
  },
  {
    id: 5,
    name: 'add_maintenance_at_workshop',
    statements: [
      `ALTER TABLE maintenance_records
        ADD COLUMN at_workshop INTEGER CHECK (
          at_workshop IS NULL OR at_workshop IN (0, 1)
        )`,
    ],
  },
  {
    id: 6,
    name: 'add_oil_filter_included',
    statements: [
      `ALTER TABLE maintenance_oil_details
        ADD COLUMN oil_filter_included INTEGER CHECK (
          oil_filter_included IS NULL OR oil_filter_included IN (0, 1)
        )`,
    ],
  },
  {
    id: 7,
    name: 'add_vehicle_oil_type',
    statements: [
      `ALTER TABLE vehicle_oil_maintenance
        ADD COLUMN oil_type TEXT`,
    ],
  },
  {
    id: 8,
    name: 'create_maintenance_brake_details',
    statements: [
      `CREATE TABLE maintenance_brake_details (
        record_id INTEGER PRIMARY KEY REFERENCES maintenance_records (id)
          ON DELETE CASCADE,
        work TEXT,
        axle TEXT CHECK (axle IS NULL OR axle IN ('front', 'rear', 'both'))
      )`,
    ],
  },
  {
    id: 9,
    name: 'create_maintenance_tire_details',
    statements: [
      `CREATE TABLE maintenance_tire_details (
        record_id INTEGER PRIMARY KEY REFERENCES maintenance_records (id)
          ON DELETE CASCADE,
        work TEXT,
        positions TEXT,
        brand TEXT,
        size TEXT
      )`,
    ],
  },
  {
    id: 10,
    name: 'add_maintenance_service_location',
    statements: [
      /* Taller is a view over this column, not a category: any record done
       * at a workshop surfaces under Taller AND under its own category —
       * same physical row, two filters. Defaults to 'unknown'; the legacy
       * parts-only at_workshop flag is backfilled below. */
      `ALTER TABLE maintenance_records
        ADD COLUMN service_location TEXT NOT NULL DEFAULT 'unknown'
          CHECK (service_location IN ('own', 'workshop', 'unknown'))`,
      `UPDATE maintenance_records SET service_location = 'workshop'
        WHERE category = 'parts' AND at_workshop = 1`,
      `UPDATE maintenance_records SET service_location = 'own'
        WHERE category = 'parts' AND at_workshop = 0`,
    ],
  },
  {
    id: 11,
    name: 'create_maintenance_part_details',
    statements: [
      `CREATE TABLE maintenance_part_details (
        record_id INTEGER PRIMARY KEY REFERENCES maintenance_records (id)
          ON DELETE CASCADE,
        component TEXT,
        work TEXT CHECK (work IS NULL OR work IN ('change', 'repair', 'inspection'))
      )`,
    ],
  },
  {
    id: 12,
    name: 'rebuild_maintenance_part_details_multi_component',
    statements: [
      /* One parts record can cover several components ("bujías y cables")
       * under a shared work — the table becomes one row per component.
       * Rebuild keeps existing rows; empty/NULL components (impossible via
       * the UI, but possible in hand-edited data) are dropped since the
       * new PK can't carry them. */
      `CREATE TABLE maintenance_part_details_new (
        record_id INTEGER NOT NULL REFERENCES maintenance_records (id)
          ON DELETE CASCADE,
        component TEXT NOT NULL,
        work TEXT CHECK (work IS NULL OR work IN ('change', 'repair', 'inspection')),
        PRIMARY KEY (record_id, component)
      )`,
      `INSERT INTO maintenance_part_details_new (record_id, component, work)
        SELECT record_id, component, work FROM maintenance_part_details
        WHERE component IS NOT NULL AND TRIM(component) != ''`,
      `DROP TABLE maintenance_part_details`,
      `ALTER TABLE maintenance_part_details_new RENAME TO maintenance_part_details`,
    ],
  },
  {
    id: 13,
    name: 'rebuild_maintenance_part_details_multi_work',
    statements: [
      /* A parts record can name several works ("cambio y reparación")
       * shared by its components — work becomes a comma-separated list
       * like brakes'/tires' work columns, so the single-value CHECK is
       * dropped. Rebuild keeps every existing row verbatim (a single
       * work value is just a one-item list). */
      `CREATE TABLE maintenance_part_details_new (
        record_id INTEGER NOT NULL REFERENCES maintenance_records (id)
          ON DELETE CASCADE,
        component TEXT NOT NULL,
        work TEXT,
        PRIMARY KEY (record_id, component)
      )`,
      `INSERT INTO maintenance_part_details_new (record_id, component, work)
        SELECT record_id, component, work FROM maintenance_part_details`,
      `DROP TABLE maintenance_part_details`,
      `ALTER TABLE maintenance_part_details_new RENAME TO maintenance_part_details`,
    ],
  },
  {
    id: 14,
    name: 'create_reminders',
    statements: [
      /* Manual recurring reminders ("Correa de distribución cada 5 años").
       * Oil/levelCheck reminders need no rows: they ARE the vehicle's oil
       * maintenance config surfaced as reminders — the two active flags
       * below are the only reminder-specific state they carry. Kilometres
       * are canonical like every odometer in the app. */
      `CREATE TABLE reminders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        notes TEXT,
        cadence_value INTEGER NOT NULL CHECK (cadence_value > 0),
        cadence_unit TEXT NOT NULL CHECK (cadence_unit IN ('months', 'years')),
        last_done_at TEXT,
        last_done_km REAL,
        active INTEGER NOT NULL DEFAULT 1,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `CREATE INDEX reminders_vehicle_idx ON reminders (vehicle_id)`,
      `ALTER TABLE vehicle_oil_maintenance
        ADD COLUMN oil_reminder_active INTEGER NOT NULL DEFAULT 1`,
      `ALTER TABLE vehicle_oil_maintenance
        ADD COLUMN level_check_reminder_active INTEGER NOT NULL DEFAULT 1`,
    ],
  },
  {
    id: 15,
    name: 'reminders_link_and_postpone',
    statements: [
      /* Registering a maintenance from a manual reminder links the physical
       * record — the sheet's "Último mantenimiento" row then navigates to it
       * and the cadence computes from real data. SET NULL: deleting the
       * record never deletes the reminder, it just falls back to the
       * user-entered last-done date. */
      `ALTER TABLE reminders
        ADD COLUMN last_record_id INTEGER REFERENCES maintenance_records (id)
          ON DELETE SET NULL`,
      /* Postponing stores the calendar date the reminder snoozes until —
       * pure display logic: the row reads "Pospuesto · fecha" and turns
       * overdue again once the date passes. Push notifications are a
       * separate phase and read this same column. */
      `ALTER TABLE reminders
        ADD COLUMN postponed_until TEXT`,
      /* Synced kinds snooze too — same column treatment, keyed per vehicle
       * since oil/levelCheck carry no rows of their own. */
      `ALTER TABLE vehicle_oil_maintenance
        ADD COLUMN oil_postponed_until TEXT`,
      `ALTER TABLE vehicle_oil_maintenance
        ADD COLUMN level_check_postponed_until TEXT`,
    ],
  },
  {
    id: 16,
    name: 'reminders_baseline_origin',
    statements: [
      /* "Empezar a contar desde hoy" stores its start point in the existing
       * last_done_at/last_done_km columns — same cadence math — but those
       * columns already held legacy user-entered dates, and the two must
       * never read the same: a start-now date is NOT a maintenance claim.
       * This flag disambiguates; NULL means the row is legacy or linked
       * (both derivable from the data itself). */
      `ALTER TABLE reminders
        ADD COLUMN baseline_origin TEXT
        CHECK (baseline_origin IS NULL OR baseline_origin = 'started_now')`,
    ],
  },
  {
    id: 17,
    name: 'reminders_explicit_none',
    statements: [
      /* "Sin mantenimiento anterior" is an explicit user decision that must
       * survive re-opening the form — otherwise a later matching record
       * would auto-link against the user's will. SQLite cannot widen a
       * CHECK constraint in place, so the table is rebuilt: same schema,
       * same data, plus 'none' as an allowed origin. NULL keeps meaning
       * "no explicit decision" (legacy rows and unresolved reminders both
       * derive from the data itself). Nothing references this table, so
       * the drop/rename cycle is safe. */
      `CREATE TABLE reminders_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        notes TEXT,
        cadence_value INTEGER NOT NULL CHECK (cadence_value > 0),
        cadence_unit TEXT NOT NULL CHECK (cadence_unit IN ('months', 'years')),
        last_done_at TEXT,
        last_done_km REAL,
        active INTEGER NOT NULL DEFAULT 1,
        last_record_id INTEGER REFERENCES maintenance_records (id) ON DELETE SET NULL,
        postponed_until TEXT,
        baseline_origin TEXT CHECK (
          baseline_origin IS NULL OR baseline_origin IN ('started_now', 'none')
        ),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `INSERT INTO reminders_new (
        id, vehicle_id, title, notes, cadence_value, cadence_unit,
        last_done_at, last_done_km, active, last_record_id, postponed_until,
        baseline_origin, created_at, updated_at
      )
      SELECT
        id, vehicle_id, title, notes, cadence_value, cadence_unit,
        last_done_at, last_done_km, active, last_record_id, postponed_until,
        baseline_origin, created_at, updated_at
      FROM reminders`,
      `DROP TABLE reminders`,
      `ALTER TABLE reminders_new RENAME TO reminders`,
      `CREATE INDEX reminders_vehicle_idx ON reminders (vehicle_id)`,
    ],
  },
  {
    id: 18,
    name: 'reminders_weekly_cadence',
    statements: [
      /* Manual reminders gain WEEKS as a cadence unit ("arrancar la moto
       * cada semana" — vehicles that sit unused need attention on a weekly
       * rhythm, and days would force mental arithmetic). SQLite cannot
       * widen a CHECK in place, so the table is rebuilt: same schema, same
       * data, plus 'weeks' as an allowed unit. Same safe drop/rename cycle
       * as migration 17. */
      `CREATE TABLE reminders_new (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        vehicle_id INTEGER NOT NULL REFERENCES vehicles (id) ON DELETE CASCADE,
        title TEXT NOT NULL,
        notes TEXT,
        cadence_value INTEGER NOT NULL CHECK (cadence_value > 0),
        cadence_unit TEXT NOT NULL CHECK (cadence_unit IN ('weeks', 'months', 'years')),
        last_done_at TEXT,
        last_done_km REAL,
        active INTEGER NOT NULL DEFAULT 1,
        last_record_id INTEGER REFERENCES maintenance_records (id) ON DELETE SET NULL,
        postponed_until TEXT,
        baseline_origin TEXT CHECK (
          baseline_origin IS NULL OR baseline_origin IN ('started_now', 'none')
        ),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )`,
      `INSERT INTO reminders_new (
        id, vehicle_id, title, notes, cadence_value, cadence_unit,
        last_done_at, last_done_km, active, last_record_id, postponed_until,
        baseline_origin, created_at, updated_at
      )
      SELECT
        id, vehicle_id, title, notes, cadence_value, cadence_unit,
        last_done_at, last_done_km, active, last_record_id, postponed_until,
        baseline_origin, created_at, updated_at
      FROM reminders`,
      `DROP TABLE reminders`,
      `ALTER TABLE reminders_new RENAME TO reminders`,
      `CREATE INDEX reminders_vehicle_idx ON reminders (vehicle_id)`,
    ],
  },
];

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
