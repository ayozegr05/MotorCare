/**
 * Manual reminder repository — all SQL for the `reminders` table.
 *
 * Oil/levelCheck reminders have no rows here: they are the vehicle's oil
 * maintenance config surfaced as reminders, and their active flags live in
 * `vehicle_oil_maintenance` (see `oil-intervals.ts`).
 *
 * Functions take the database handle explicitly so they are unit-testable
 * with a fake. All values are bound parameters.
 */

import type { MaintenanceDatabase } from '@/features/maintenance/repository';
import type { ManualReminder, NewManualReminder } from '@/features/reminders/types';

interface ReminderRow {
  id: number;
  vehicle_id: number;
  title: string;
  notes: string | null;
  cadence_value: number;
  cadence_unit: ManualReminder['cadenceUnit'];
  last_done_at: string | null;
  last_done_km: number | null;
  active: number;
  last_record_id: number | null;
  postponed_until: string | null;
  baseline_origin: 'started_now' | 'none' | null;
  created_at: string;
  updated_at: string;
}

const COLUMNS = `id, vehicle_id, title, notes, cadence_value, cadence_unit,
  last_done_at, last_done_km, active, last_record_id, postponed_until,
  baseline_origin, created_at, updated_at`;

function rowToReminder(row: ReminderRow): ManualReminder {
  return {
    id: row.id,
    vehicleId: row.vehicle_id,
    title: row.title,
    notes: row.notes,
    cadenceValue: row.cadence_value,
    cadenceUnit: row.cadence_unit,
    lastDoneAt: row.last_done_at,
    lastDoneKm: row.last_done_km,
    lastRecordId: row.last_record_id,
    postponedUntil: row.postponed_until,
    baselineOrigin: row.baseline_origin,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

/** Every manual reminder for one vehicle, oldest first. */
export function listManualRemindersForVehicle(
  db: MaintenanceDatabase,
  vehicleId: number,
): ManualReminder[] {
  return db
    .getAllSync<ReminderRow>(
      `SELECT ${COLUMNS} FROM reminders
       WHERE vehicle_id = ?
       ORDER BY created_at ASC, id ASC`,
      [vehicleId],
    )
    .map(rowToReminder);
}

export function getManualReminder(db: MaintenanceDatabase, id: number): ManualReminder | null {
  const row = db.getFirstSync<ReminderRow>(`SELECT ${COLUMNS} FROM reminders WHERE id = ?`, [id]);
  return row ? rowToReminder(row) : null;
}

export function createManualReminder(
  db: MaintenanceDatabase,
  reminder: NewManualReminder,
  now: string = new Date().toISOString(),
): ManualReminder {
  const result = db.runSync(
    `INSERT INTO reminders (
      vehicle_id, title, notes, cadence_value, cadence_unit,
      last_done_at, last_done_km, active, last_record_id, baseline_origin,
      created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      reminder.vehicleId,
      reminder.title,
      reminder.notes,
      reminder.cadenceValue,
      reminder.cadenceUnit,
      reminder.lastDoneAt,
      reminder.lastDoneKm,
      1,
      reminder.lastRecordId,
      reminder.baselineOrigin,
      now,
      now,
    ],
  );
  return {
    ...reminder,
    id: result.lastInsertRowId,
    postponedUntil: null,
    createdAt: now,
    updatedAt: now,
  };
}

export function updateManualReminder(
  db: MaintenanceDatabase,
  id: number,
  reminder: NewManualReminder,
  now: string = new Date().toISOString(),
): void {
  db.runSync(
    `UPDATE reminders SET
      vehicle_id = ?, title = ?, notes = ?, cadence_value = ?, cadence_unit = ?,
      last_done_at = ?, last_done_km = ?, active = ?, last_record_id = ?,
      baseline_origin = ?, updated_at = ?
     WHERE id = ?`,
    [
      reminder.vehicleId,
      reminder.title,
      reminder.notes,
      reminder.cadenceValue,
      reminder.cadenceUnit,
      reminder.lastDoneAt,
      reminder.lastDoneKm,
      1,
      reminder.lastRecordId,
      reminder.baselineOrigin,
      now,
      id,
    ],
  );
}

/**
 * Links the physical record registered through this reminder and clears any
 * snooze — the maintenance is done, there is nothing left to postpone. The
 * user-entered last-done stays as the fallback for if the record is deleted.
 */
export function linkManualReminderToRecord(
  db: MaintenanceDatabase,
  id: number,
  recordId: number,
  now: string = new Date().toISOString(),
): void {
  db.runSync(
    'UPDATE reminders SET last_record_id = ?, postponed_until = NULL, updated_at = ? WHERE id = ?',
    [recordId, now, id],
  );
}

/** Sets or clears the snooze date (`YYYY-MM-DD`); null re-arms the reminder. */
export function setManualReminderPostponed(
  db: MaintenanceDatabase,
  id: number,
  until: string | null,
  now: string = new Date().toISOString(),
): void {
  db.runSync('UPDATE reminders SET postponed_until = ?, updated_at = ? WHERE id = ?', [
    until,
    now,
    id,
  ]);
}

export function deleteManualReminder(db: MaintenanceDatabase, id: number): void {
  db.runSync('DELETE FROM reminders WHERE id = ?', [id]);
}
