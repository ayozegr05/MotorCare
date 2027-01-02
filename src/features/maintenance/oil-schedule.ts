/**
 * Oil maintenance schedule — pure, deterministic computation.
 *
 * Given the vehicle's interval config, its latest `oil` record, the current
 * odometer and an injected "today" calendar date, computes the next due
 * point for each of the four criteria independently. No defaults are
 * invented: without a configured interval the criterion is `unconfigured`,
 * and without a baseline record the criterion is `unknown` — the UI shows
 * nothing instead of fabricating dates or odometers.
 *
 * Calendar math stays in UTC: `performed_at` is stored as `YYYY-MM-DD` and
 * the produced targets use the same format, so device timezones can never
 * shift a due date across midnight.
 */

import type { OilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import type { Vehicle } from '@/features/vehicles/types';

export type OilDueStatus = 'unconfigured' | 'unknown' | 'ok' | 'due';

export interface OilCriterion {
  status: OilDueStatus;
  /** Canonical km at which the item comes due — only for km criteria. */
  targetKm?: number;
  /** `YYYY-MM-DD` on which the item comes due — only for day criteria. */
  targetDate?: string;
}

export interface OilSchedule {
  oilChangeKm: OilCriterion;
  oilChangeDays: OilCriterion;
  levelCheckKm: OilCriterion;
  levelCheckDays: OilCriterion;
}

export interface OilScheduleInput {
  vehicle: Vehicle;
  config: OilMaintenanceConfig | null;
  lastOilRecord: MaintenanceRecord | null;
  /** Canonical kilometres read on the vehicle right now. */
  currentOdometerKm: number;
  /** Injected calendar date `YYYY-MM-DD` — keeps the result deterministic. */
  today: string;
}

const DAY_MS = 24 * 60 * 60 * 1000;

/** Adds `days` to a `YYYY-MM-DD` calendar date in UTC, same format out. */
export function addCalendarDays(isoDate: string, days: number): string {
  const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day) + days * DAY_MS).toISOString().slice(0, 10);
}

function byKm(
  intervalKm: number | null,
  baselineKm: number | null,
  currentKm: number,
): OilCriterion {
  if (intervalKm === null) {
    return { status: 'unconfigured' };
  }
  if (baselineKm === null) {
    return { status: 'unknown' };
  }
  const targetKm = baselineKm + intervalKm;
  return { status: currentKm >= targetKm ? 'due' : 'ok', targetKm };
}

function byDays(
  intervalDays: number | null,
  baselineDate: string | null,
  today: string,
): OilCriterion {
  if (intervalDays === null) {
    return { status: 'unconfigured' };
  }
  if (baselineDate === null) {
    return { status: 'unknown' };
  }
  const targetDate = addCalendarDays(baselineDate, intervalDays);
  /* Strictly past: reaching the target date means it is due TODAY, not
   * yet overdue — it becomes due from tomorrow on. */
  return { status: today > targetDate ? 'due' : 'ok', targetDate };
}

export function computeOilSchedule({
  config,
  lastOilRecord,
  currentOdometerKm,
  today,
}: OilScheduleInput): OilSchedule {
  const baselineKm = lastOilRecord?.odometerKm ?? null;
  const baselineDate = lastOilRecord?.performedAt.slice(0, 10) ?? null;

  return {
    oilChangeKm: byKm(config?.oilChangeKm ?? null, baselineKm, currentOdometerKm),
    oilChangeDays: byDays(config?.oilChangeDays ?? null, baselineDate, today),
    levelCheckKm: byKm(config?.levelCheckKm ?? null, baselineKm, currentOdometerKm),
    levelCheckDays: byDays(config?.levelCheckDays ?? null, baselineDate, today),
  };
}
