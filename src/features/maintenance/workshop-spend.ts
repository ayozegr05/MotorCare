/**
 * Spend breakdown for the Taller "Desglose de gastos" screen.
 *
 * Pure in-memory aggregation over the workshop records the repository
 * already returns — no extra SQL, no stats table. Grouping uses the
 * record's real `performedAt` calendar date (`YYYY-MM-DD`), so year and
 * month come straight from the ISO prefix.
 *
 * Rules: only `serviceLocation === 'workshop'` records participate; every
 * record counts as a job; `cost === null` adds 0 to the totals without
 * breaking them. Amounts stay raw internally — formatting is the UI's job.
 */

import type { MaintenanceRecord } from '@/features/maintenance/types';

export interface WorkshopSpendMonth {
  /** 1-12 calendar month. */
  month: number;
  total: number;
  jobs: number;
  /** Records that make up the month, newest first. */
  records: MaintenanceRecord[];
}

export interface WorkshopSpendYear {
  year: number;
  total: number;
  jobs: number;
  /** Months with at least one record, newest first. */
  months: WorkshopSpendMonth[];
}

export interface WorkshopSpendBreakdown {
  total: number;
  jobs: number;
  /** Years with at least one record, newest first. */
  years: WorkshopSpendYear[];
}

export function workshopSpendBreakdown(records: MaintenanceRecord[]): WorkshopSpendBreakdown {
  const byYear = new Map<
    number,
    { total: number; jobs: number; months: Map<number, WorkshopSpendMonth> }
  >();

  for (const record of records) {
    if (record.serviceLocation !== 'workshop') continue;
    const year = Number(record.performedAt.slice(0, 4));
    const month = Number(record.performedAt.slice(5, 7));
    if (!Number.isInteger(year) || year === 0 || !Number.isInteger(month) || month === 0) continue;

    const yearEntry = byYear.get(year) ?? { total: 0, jobs: 0, months: new Map() };
    const monthEntry = yearEntry.months.get(month) ?? { month, total: 0, jobs: 0, records: [] };

    const cost = record.cost ?? 0;
    yearEntry.total += cost;
    yearEntry.jobs += 1;
    monthEntry.total += cost;
    monthEntry.jobs += 1;
    monthEntry.records.push(record);
    yearEntry.months.set(month, monthEntry);
    byYear.set(year, yearEntry);
  }

  const years: WorkshopSpendYear[] = [...byYear.entries()]
    .map(([year, entry]) => ({
      year,
      total: entry.total,
      jobs: entry.jobs,
      months: [...entry.months.values()]
        .map((monthEntry) => ({
          ...monthEntry,
          records: [...monthEntry.records].sort(
            (a, b) => b.performedAt.localeCompare(a.performedAt) || b.id - a.id,
          ),
        }))
        .sort((a, b) => b.month - a.month),
    }))
    .sort((a, b) => b.year - a.year);

  return {
    total: years.reduce((sum, y) => sum + y.total, 0),
    jobs: years.reduce((sum, y) => sum + y.jobs, 0),
    years,
  };
}
