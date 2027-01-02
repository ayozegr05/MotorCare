/**
 * Reminder scheduling — pure, deterministic computation.
 *
 * Builds the unified `ReminderEntry` list for one vehicle from its real data:
 *
 * - **oil / levelCheck**: exist when the matching interval is configured in
 *   the vehicle's oil maintenance config. Due targets come from the same
 *   `computeOilSchedule` the vehicle's oil card uses, so the reminder list
 *   and the card can never disagree. The baseline is the latest `oil`
 *   maintenance record; without one the target is honestly unknown.
 * - **manual**: the baseline is the last-done date the user entered in the
 *   reminder form. The visual-phase heuristic of guessing a parts record is
 *   gone on purpose: with real data an unrelated record (brake pads are not
 *   a timing belt) would fabricate wrong due dates. Automatic linkage when
 *   the user registers the maintenance belongs to the reminder-logic phase.
 *
 * Calendar math stays in UTC like the rest of the app; `today` is injected
 * so tests are deterministic.
 */

import type { OilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import { addCalendarDays, computeOilSchedule } from '@/features/maintenance/oil-schedule';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { manualBaselineOrigin } from '@/features/reminders/types';
import type { ManualReminder, ReminderEntry, ReminderKind } from '@/features/reminders/types';
import type { Vehicle } from '@/features/vehicles/types';

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between two `YYYY-MM-DD` calendar dates, UTC math only. */
export function calendarDayDiff(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = toIso.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}

/**
 * Adds whole months to a `YYYY-MM-DD` date in UTC, clamping the day to the
 * target month length (31 ene + 1 mes → 28/29 feb, never 3 mar). Years are
 * just twelve-month steps.
 */
export function addCalendarMonths(isoDate: string, months: number): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  const total = month - 1 + months;
  const targetYear = year + Math.floor(total / 12);
  const targetMonth = ((total % 12) + 12) % 12;
  const daysInTarget = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  return new Date(Date.UTC(targetYear, targetMonth, Math.min(day, daysInTarget)))
    .toISOString()
    .slice(0, 10);
}

/**
 * Elapsed time since an overdue target, in calendar units — real calendar
 * months (not 30-day approximations). Trimmed to the two most significant
 * consecutive units: days under a month, months+days under a year,
 * years+months beyond. Precision is scale-appropriate: nobody needs the
 * leftover days of a 2-year overdue.
 */
export function elapsedParts(
  fromIso: string,
  toIso: string,
): { years: number; months: number; days: number } {
  let years = 0;
  while (addCalendarMonths(fromIso, (years + 1) * 12) <= toIso) years += 1;
  const yearBase = addCalendarMonths(fromIso, years * 12);
  let months = 0;
  while (addCalendarMonths(yearBase, months + 1) <= toIso) months += 1;
  const monthBase = addCalendarMonths(yearBase, months);
  const days = calendarDayDiff(monthBase, toIso);
  if (years > 0) {
    return { years, months, days: 0 };
  }
  return { years: 0, months, days };
}

export interface VehicleReminderInput {
  vehicle: Vehicle;
  config: OilMaintenanceConfig | null;
  /** Synced reminders' flags + snooze dates; null when no config row exists. */
  reminderFlags: {
    oilPostponedUntil: string | null;
    levelCheckPostponedUntil: string | null;
  } | null;
  lastOilRecord: MaintenanceRecord | null;
  manualReminders: ManualReminder[];
  /** Records linked from manual reminders, keyed by record id. */
  linkedRecords?: Map<number, MaintenanceRecord>;
  /** Injected `YYYY-MM-DD` — keeps the result deterministic. */
  today: string;
}

/** A snooze date in the present/future suppresses the overdue read. */
export function isPostponed(postponedUntil: string | null | undefined, today: string): boolean {
  return postponedUntil != null && postponedUntil >= today;
}

interface CriterionLike {
  status: 'unconfigured' | 'unknown' | 'ok' | 'due';
  targetKm?: number;
  targetDate?: string;
}

/**
 * Shared computation for the two synced kinds: merges the km and the date
 * criteria into one entry state. Overdue wins over ok; a date target gives
 * the countdown/overdue-days, a km target is the display fallback.
 */
function syncedEntry(
  kind: Exclude<ReminderKind, 'manual'>,
  vehicle: Vehicle,
  config: OilMaintenanceConfig,
  baseline: MaintenanceRecord | null,
  criteria: CriterionLike[],
  intervalDays: number | null,
  intervalKm: number | null,
  today: string,
  postponedUntil: string | null,
): ReminderEntry {
  const configured = criteria.filter((c) => c.status !== 'unconfigured');
  const baselineMissing = baseline === null;
  const snoozed = isPostponed(postponedUntil, today);
  const due = configured.some((c) => c.status === 'due') && !snoozed;

  const dateTargets = configured
    .map((c) => c.targetDate)
    .filter((d): d is string => d !== undefined)
    .sort();
  const kmTargets = configured
    .map((c) => c.targetKm)
    .filter((k): k is number => k !== undefined)
    .sort((a, b) => a - b);

  const nextDue = dateTargets[0];
  /* Day counts only exist when a DATE target has passed. A km-driven overdue
   * (odometer past target while the date target is still ahead) carries no
   * day count — it reads plain "Vencido", never a fabricated "hace 0 días". */
  const overdueDays =
    due && nextDue !== undefined && today > nextDue ? calendarDayDiff(nextDue, today) : undefined;
  const overdueElapsed = overdueDays !== undefined ? elapsedParts(nextDue!, today) : undefined;

  return {
    key: kind,
    kind,
    vehicleId: vehicle.id,
    status: due ? 'overdue' : 'upcoming',
    overdueDays,
    overdueElapsed,
    overdueKm:
      due && kmTargets[0] !== undefined && vehicle.odometerKm > kmTargets[0]
        ? vehicle.odometerKm - kmTargets[0]
        : undefined,
    nextDue,
    dueToday: !due && nextDue === today,
    nextDueKm: kmTargets[0],
    baselineMissing,
    intervalDays: intervalDays ?? undefined,
    intervalKm: intervalKm ?? undefined,
    lastDoneAt: baseline?.performedAt.slice(0, 10),
    lastDoneKm: baseline?.odometerKm ?? undefined,
    lastRecordId: baseline?.id,
    postponedUntil: snoozed ? postponedUntil! : undefined,
  };
}

/**
 * All reminders of one vehicle — active and inactive (the list mutes the
 * inactive ones instead of hiding them: a hidden reminder could never be
 * re-enabled). Sorted so callers can group by status without re-ordering.
 */
export function computeVehicleReminders(input: VehicleReminderInput): ReminderEntry[] {
  const { vehicle, config, reminderFlags, lastOilRecord, manualReminders, today } = input;
  const linkedRecords = input.linkedRecords ?? new Map<number, MaintenanceRecord>();
  const entries: ReminderEntry[] = [];

  if (config) {
    const schedule = computeOilSchedule({
      vehicle,
      config,
      lastOilRecord,
      currentOdometerKm: vehicle.odometerKm,
      today,
    });

    if (config.oilChangeDays !== null || config.oilChangeKm !== null) {
      entries.push(
        syncedEntry(
          'oil',
          vehicle,
          config,
          lastOilRecord,
          [schedule.oilChangeKm, schedule.oilChangeDays],
          config.oilChangeDays,
          config.oilChangeKm,
          today,
          reminderFlags?.oilPostponedUntil ?? null,
        ),
      );
    }

    if (config.levelCheckDays !== null || config.levelCheckKm !== null) {
      entries.push(
        syncedEntry(
          'levelCheck',
          vehicle,
          config,
          lastOilRecord,
          [schedule.levelCheckKm, schedule.levelCheckDays],
          config.levelCheckDays,
          config.levelCheckKm,
          today,
          reminderFlags?.levelCheckPostponedUntil ?? null,
        ),
      );
    }
  }

  for (const manual of manualReminders) {
    /* The linked physical record is the truth once it exists — the
     * user-entered last-done is only the fallback baseline. */
    const linked = manual.lastRecordId != null ? linkedRecords.get(manual.lastRecordId) : undefined;
    const baselineDate = linked?.performedAt.slice(0, 10) ?? manual.lastDoneAt;
    const baselineKm = linked?.odometerKm ?? manual.lastDoneKm;
    const baselineMissing = baselineDate === null || baselineDate === undefined;
    const snoozed = isPostponed(manual.postponedUntil, today);
    let status: ReminderEntry['status'] = 'upcoming';
    let nextDue: string | undefined;
    let overdueDays: number | undefined;
    let overdueElapsed: ReminderEntry['overdueElapsed'];

    if (!baselineMissing) {
      nextDue =
        manual.cadenceUnit === 'weeks'
          ? addCalendarDays(baselineDate!, manual.cadenceValue * 7)
          : addCalendarMonths(
              baselineDate!,
              manual.cadenceUnit === 'years' ? manual.cadenceValue * 12 : manual.cadenceValue,
            );
      if (today > nextDue && !snoozed) {
        status = 'overdue';
        overdueDays = calendarDayDiff(nextDue, today);
        overdueElapsed = elapsedParts(nextDue, today);
      }
    }

    entries.push({
      key: `manual-${manual.id}`,
      kind: 'manual',
      vehicleId: vehicle.id,
      manualId: manual.id,
      customTitle: manual.title,
      notes: manual.notes,
      status,
      overdueDays,
      overdueElapsed,
      nextDue,
      dueToday: status === 'upcoming' && nextDue === today,
      baselineMissing,
      cadenceValue: manual.cadenceValue,
      cadenceUnit: manual.cadenceUnit,
      lastDoneAt: baselineDate ?? undefined,
      lastDoneKm: baselineKm ?? undefined,
      lastRecordId: linked?.id,
      baselineOrigin: manualBaselineOrigin(manual),
      postponedUntil: snoozed ? manual.postponedUntil! : undefined,
    });
  }

  return entries;
}
