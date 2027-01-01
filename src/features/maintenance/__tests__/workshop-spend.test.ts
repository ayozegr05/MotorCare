import { describe, expect, it } from '@jest/globals';

import type { MaintenanceRecord } from '@/features/maintenance/types';
import { workshopSpendBreakdown } from '@/features/maintenance/workshop-spend';

function record(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  return {
    id: 1,
    vehicleId: 1,
    category: 'oil',
    performedAt: '2026-01-15',
    odometerKm: null,
    cost: null,
    provider: null,
    atWorkshop: null,
    serviceLocation: 'workshop',
    notes: null,
    oil: null,
    brakes: null,
    tires: null,
    parts: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('workshopSpendBreakdown', () => {
  it('returns zeros for no records and ignores non-workshop records', () => {
    expect(workshopSpendBreakdown([])).toEqual({ total: 0, jobs: 0, years: [] });
    expect(
      workshopSpendBreakdown([
        record({ cost: 50, serviceLocation: 'own' }),
        record({ cost: 50, serviceLocation: 'unknown' }),
      ]),
    ).toEqual({ total: 0, jobs: 0, years: [] });
  });

  it('sums the total spend and counts every job', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: 100 }),
      record({ id: 2, cost: 45.5 }),
      record({ id: 3, cost: null }),
    ]);

    expect(result.total).toBe(145.5);
    expect(result.jobs).toBe(3);
  });

  it('counts cost-less records as jobs without raising the totals', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: null, performedAt: '2026-03-10' }),
      record({ id: 2, cost: 30, performedAt: '2026-03-20' }),
    ]);

    expect(result.years[0].jobs).toBe(2);
    expect(result.years[0].total).toBe(30);
    expect(result.years[0].months[0]).toMatchObject({ month: 3, total: 30, jobs: 2 });
  });

  it('groups by year, newest first', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: 10, performedAt: '2024-05-01' }),
      record({ id: 2, cost: 20, performedAt: '2026-01-01' }),
      record({ id: 3, cost: 30, performedAt: '2025-12-31' }),
    ]);

    expect(result.years.map((y) => y.year)).toEqual([2026, 2025, 2024]);
    expect(result.years.map((y) => y.total)).toEqual([20, 30, 10]);
  });

  it('groups a year into months, newest first', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: 10, performedAt: '2026-01-10' }),
      record({ id: 2, cost: 20, performedAt: '2026-12-10' }),
      record({ id: 3, cost: 30, performedAt: '2026-12-25' }),
      record({ id: 4, cost: 40, performedAt: '2026-06-01' }),
    ]);

    const year = result.years[0];
    expect(year.jobs).toBe(4);
    expect(year.total).toBe(100);
    expect(year.months.map((m) => m.month)).toEqual([12, 6, 1]);
    // December aggregates the two records.
    expect(year.months[0]).toMatchObject({ month: 12, total: 50, jobs: 2 });
    expect(year.months[0].records.map((r) => r.id)).toEqual([3, 2]);
  });

  it('lists each month’s records newest first', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: 10, performedAt: '2026-03-05' }),
      record({ id: 2, cost: 20, performedAt: '2026-03-20' }),
      record({ id: 3, cost: 30, performedAt: '2026-03-12' }),
    ]);

    const month = result.years[0].months[0];
    expect(month.records.map((r) => r.id)).toEqual([2, 3, 1]);
    expect(month.records[0].cost).toBe(20);
  });

  it('keeps a year whose records carry no cost at 0 but counted', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: null, performedAt: '2025-04-10' }),
      record({ id: 2, cost: null, performedAt: '2025-08-10' }),
      record({ id: 3, cost: 90, performedAt: '2026-01-10' }),
    ]);

    const [y2026, y2025] = result.years;
    expect(y2026.total).toBe(90);
    expect(y2025).toMatchObject({ year: 2025, total: 0, jobs: 2 });
    expect(y2025.months).toHaveLength(2);
  });

  it('surfaces a single year too', () => {
    const result = workshopSpendBreakdown([record({ id: 1, cost: 25, performedAt: '2026-02-02' })]);

    expect(result.years).toHaveLength(1);
    expect(result.years[0].months).toHaveLength(1);
    expect(result.years[0].months[0]).toMatchObject({ month: 2, total: 25, jobs: 1 });
    expect(result.years[0].months[0].records.map((r) => r.id)).toEqual([1]);
  });

  it('skips malformed dates without breaking the totals', () => {
    const result = workshopSpendBreakdown([
      record({ id: 1, cost: 10, performedAt: 'bad-date' }),
      record({ id: 2, cost: 20, performedAt: '2026-01-10' }),
    ]);

    expect(result.jobs).toBe(1);
    expect(result.total).toBe(20);
  });
});
