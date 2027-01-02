/**
 * Reminder domain types.
 *
 * Two storage models behind one display shape:
 *
 * - **Manual** reminders ("Correa de distribución cada 5 años") are rows in
 *   the `reminders` table — the user creates, edits and deletes them.
 * - **Oil / levelCheck** reminders carry no rows of their own: they ARE the
 *   vehicle's oil maintenance config surfaced as reminders. The interval the
 *   reminder form edits is the same row the vehicle's oil card edits — one
 *   value, two doors. Their only reminder-specific state is the active flag
 *   on `vehicle_oil_maintenance`.
 *
 * `ReminderEntry` is the unified display model the list, the sheet and the
 * form consume; `computeVehicleReminders` in `schedule.ts` builds it.
 */

export type ReminderKind = 'oil' | 'levelCheck' | 'manual';
export type ReminderStatus = 'overdue' | 'upcoming';
export type ReminderCadenceUnit = 'weeks' | 'months' | 'years';

/** A manual reminder row as persisted in the `reminders` table. */
export interface ManualReminder {
  id: number;
  vehicleId: number;
  title: string;
  notes: string | null;
  cadenceValue: number;
  cadenceUnit: ReminderCadenceUnit;
  /** `YYYY-MM-DD` of the last maintenance, as entered by the user. */
  lastDoneAt: string | null;
  /** Canonical kilometres at the last maintenance. */
  lastDoneKm: number | null;
  /** Real maintenance record linked when the user registers through this
   *  reminder — the cadence baseline and the sheet row's navigation target.
   *  Null until the first registration; the user-entered last-done is the
   *  fallback baseline. */
  lastRecordId: number | null;
  /** ISO date the reminder snoozes until — display-only for now; push
   *  notifications land in a later phase and read this same value. */
  postponedUntil: string | null;
  /** 'started_now' marks that lastDoneAt/lastDoneKm hold the user-chosen
   *  START POINT of the count — not a maintenance that happened. 'none'
   *  is the explicit "Sin mantenimiento anterior" decision — it blocks
   *  auto-matching forever. Null means no explicit decision: the row is
   *  legacy, linked or unresolved, all derivable from the data itself. */
  baselineOrigin: 'started_now' | 'none' | null;
  createdAt: string;
  updatedAt: string;
}

/** Where a manual reminder's cadence baseline comes from — derived, never
 *  stored as a duplicate truth:
 *  - `linked_record`: a real maintenance record backs the count;
 *  - `started_now`: the user chose to start counting from a day they picked;
 *  - `legacy`: a user-entered last-done date from before the link model;
 *  - `unresolved`: no reference yet — the entry reads "Sin registros previos". */
export type ManualBaselineOrigin = 'linked_record' | 'started_now' | 'legacy' | 'unresolved';

export function manualBaselineOrigin(
  reminder: Pick<ManualReminder, 'lastRecordId' | 'baselineOrigin' | 'lastDoneAt'>,
): ManualBaselineOrigin {
  if (reminder.lastRecordId != null) return 'linked_record';
  if (reminder.baselineOrigin === 'started_now') return 'started_now';
  if (reminder.lastDoneAt) return 'legacy';
  /* Virgin reminder — no link, no decision, no dates. The entry reads
   * "Sin registros previos" until the user links a real record: registering
   * the maintenance from the reminder's sheet auto-links it, or the edit
   * form's picker links it explicitly. A stored 'none' flag — written by a
   * picker choice that no longer exists — falls through here as well:
   * undecided is undecided. */
  return 'unresolved';
}

/** Fields the create/edit form writes; timestamps and id are the repository's. */
export interface NewManualReminder {
  vehicleId: number;
  title: string;
  notes: string | null;
  cadenceValue: number;
  cadenceUnit: ReminderCadenceUnit;
  /** Legacy bootstrap baseline, no longer editable in the form — preserved
   *  as the fallback for rows that predate the record-link model. New
   *  reminders always write null here; the linked record is the baseline. */
  lastDoneAt: string | null;
  lastDoneKm: number | null;
  /** The form's linked-record picker writes this; null = not linked. */
  lastRecordId: number | null;
  /** 'started_now' when the user picks "Empezar a contar desde hoy" — the
   *  start point travels in lastDoneAt/lastDoneKm. 'none' when the user
   *  explicitly chooses "Sin mantenimiento anterior". Null otherwise. */
  baselineOrigin: 'started_now' | 'none' | null;
}

/**
 * One row in the reminders list — the real, computed replacement for the
 * visual-phase mock. Dates are ISO `YYYY-MM-DD`; kilometres canonical.
 */
export interface ReminderEntry {
  /** Stable key within the vehicle group: 'oil' | 'levelCheck' | 'manual-<id>'. */
  key: string;
  kind: ReminderKind;
  vehicleId: number;
  /** Set for manual reminders — the edit form loads the row by it. */
  manualId?: number;
  /** Manual reminders carry their own name; oil/levelCheck use the type label. */
  customTitle?: string;
  notes?: string | null;
  status: ReminderStatus;
  /** Whole days past the due date — overdue entries with a date target. */
  overdueDays?: number;
  /** Elapsed overdue time in calendar units, trimmed to the two most
   *  significant consecutive ones — the humanized "hace 10 meses y 8 días"
   *  replacement for raw day counts. Present whenever overdueDays is. */
  overdueElapsed?: { years: number; months: number; days: number };
  /** Canonical km past the km target — km-driven overdue entries. The app
   *  cannot know WHEN the odometer crossed (no live readings), but the
   *  excess mileage is honest, computable and useful. */
  overdueKm?: number;
  /** ISO next-due date when a date target exists. */
  nextDue?: string;
  /** True when the date target IS today: reads "Vence hoy" and never counts
   *  as overdue — an entry becomes overdue the day after its target. */
  dueToday?: boolean;
  /** Canonical km target when a km interval exists — display fallback. */
  nextDueKm?: number;
  /** True when no baseline exists yet (no maintenance record, no last-done
   *  date entered): the entry is real but no target can be computed. */
  baselineMissing: boolean;
  /* -- cadence display inputs ------------------------------------------ */
  /** Synced kinds: the configured interval in days / canonical km. */
  intervalDays?: number;
  intervalKm?: number;
  /** Manual kind: the stored recurrence. */
  cadenceValue?: number;
  cadenceUnit?: ReminderCadenceUnit;
  /* -- last-done row ---------------------------------------------------- */
  lastDoneAt?: string;
  lastDoneKm?: number;
  /** Real maintenance record the last-done row links to, when one exists. */
  lastRecordId?: number;
  /** Manual kind only: how the baseline came to be — started_now rows must
   *  never read as "último mantenimiento", they count FROM a chosen day. */
  baselineOrigin?: ManualBaselineOrigin;
  /** ISO snooze date — while it is today or in the future the entry reads
   *  "Pospuesto · fecha" and never as overdue. */
  postponedUntil?: string;
}

/** A vehicle with its computed reminders — one section in the list. */
export interface VehicleReminderGroup {
  vehicleId: number;
  reminders: ReminderEntry[];
}
