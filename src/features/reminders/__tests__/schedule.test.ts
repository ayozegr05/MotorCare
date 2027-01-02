import { describe, expect, it } from '@jest/globals';

import type { OilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import {
  addCalendarMonths,
  calendarDayDiff,
  computeVehicleReminders,
  type VehicleReminderInput,
} from '@/features/reminders/schedule';
import type { ManualReminder } from '@/features/reminders/types';
import type { Vehicle } from '@/features/vehicles/types';

const vehicle: Vehicle = {
  id: 7,
  vehicleType: 'car',
  make: 'Seat',
  model: 'Ibiza',
  year: 2018,
  engine: '1.0 TSI',
  fuelType: 'petrol',
  odometerKm: 200000,
  preferredDistanceUnit: 'km',
  photoUri: null,
  notes: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
};

const config: OilMaintenanceConfig = {
  oilType: null,
  oilChangeKm: 15000,
  oilChangeDays: 180,
  levelCheckKm: null,
  levelCheckDays: 30,
};

const oilRecord = {
  id: 42,
  vehicleId: 7,
  category: 'oil',
  performedAt: '2026-01-01',
  odometerKm: 195000,
} as unknown as MaintenanceRecord;

function manualReminder(overrides: Partial<ManualReminder> = {}): ManualReminder {
  return {
    id: 3,
    vehicleId: 7,
    title: 'Correa de distribución',
    notes: null,
    cadenceValue: 5,
    cadenceUnit: 'years',
    lastDoneAt: '2022-03-20',
    lastDoneKm: 198000,
    lastRecordId: null,
    postponedUntil: null,
    baselineOrigin: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

function input(overrides: Partial<VehicleReminderInput> = {}): VehicleReminderInput {
  return {
    vehicle,
    config,
    reminderFlags: {
      oilPostponedUntil: null,
      levelCheckPostponedUntil: null,
    },
    lastOilRecord: oilRecord,
    manualReminders: [],
    today: '2026-06-01',
    ...overrides,
  };
}

describe('calendar helpers', () => {
  it('addCalendarMonths clamps the day to short months', () => {
    expect(addCalendarMonths('2026-01-31', 1)).toBe('2026-02-28');
    expect(addCalendarMonths('2024-01-31', 1)).toBe('2024-02-29');
  });

  it('addCalendarMonths handles year rollover both ways', () => {
    expect(addCalendarMonths('2026-11-15', 3)).toBe('2027-02-15');
    expect(addCalendarMonths('2026-03-20', 60)).toBe('2031-03-20');
  });

  it('calendarDayDiff counts whole days', () => {
    expect(calendarDayDiff('2026-05-20', '2026-06-01')).toBe(12);
    expect(calendarDayDiff('2026-06-01', '2026-05-20')).toBe(-12);
  });
});

describe('computeVehicleReminders — synced kinds', () => {
  it('creates the oil entry with real target date and km', () => {
    const entries = computeVehicleReminders(input());
    const oil = entries.find((e) => e.kind === 'oil')!;
    // Baseline 2026-01-01 + 180 days = 2026-06-30; 195000 + 15000 = 210000 km.
    expect(oil.nextDue).toBe('2026-06-30');
    expect(oil.nextDueKm).toBe(210000);
    expect(oil.status).toBe('upcoming');
    expect(oil.intervalDays).toBe(180);
    expect(oil.intervalKm).toBe(15000);
    expect(oil.lastDoneAt).toBe('2026-01-01');
    expect(oil.lastDoneKm).toBe(195000);
    expect(oil.lastRecordId).toBe(42);
    expect(oil.baselineMissing).toBe(false);
  });

  it('marks the entry overdue once the date target passes', () => {
    const entries = computeVehicleReminders(input({ today: '2026-07-12' }));
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.status).toBe('overdue');
    expect(oil.overdueDays).toBe(12);
  });

  it('marks the entry overdue when only the km target passes', () => {
    const entries = computeVehicleReminders(input({ vehicle: { ...vehicle, odometerKm: 210500 } }));
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.status).toBe('overdue');
  });

  it('a km-driven overdue with the date target still ahead carries no day count', () => {
    // The date target (2026-06-30) is still ahead of today (2026-06-01), but
    // the odometer is past the km target: the entry is legitimately overdue
    // with NO fabricated "hace 0 días".
    const entries = computeVehicleReminders(input({ vehicle: { ...vehicle, odometerKm: 210500 } }));
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.status).toBe('overdue');
    expect(oil.nextDue).toBe('2026-06-30');
    expect(oil.overdueDays).toBeUndefined();
  });

  it('a km-driven overdue reports the honest excess mileage', () => {
    // Odometer 210.500, km target 210.000 → exactly 500 km past, no invention.
    const entries = computeVehicleReminders(input({ vehicle: { ...vehicle, odometerKm: 210500 } }));
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.overdueKm).toBe(500);
  });

  it('an up-to-date entry never carries a km excess', () => {
    const entries = computeVehicleReminders(input());
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.overdueKm).toBeUndefined();
  });

  it('honestly reports the missing baseline without inventing targets', () => {
    const entries = computeVehicleReminders(input({ lastOilRecord: null }));
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.baselineMissing).toBe(true);
    expect(oil.nextDue).toBeUndefined();
    expect(oil.status).toBe('upcoming');
    expect(oil.lastRecordId).toBeUndefined();
  });

  it('omits kinds whose interval is not configured', () => {
    const noLevel: OilMaintenanceConfig = { ...config, levelCheckDays: null };
    const entries = computeVehicleReminders(input({ config: noLevel }));
    expect(entries.find((e) => e.kind === 'levelCheck')).toBeUndefined();
    expect(entries.find((e) => e.kind === 'oil')).toBeDefined();
  });

  it('creates nothing at all without config', () => {
    const entries = computeVehicleReminders(input({ config: null, reminderFlags: null }));
    expect(entries).toHaveLength(0);
  });
});

describe('computeVehicleReminders — manual kind', () => {
  it('computes next due from the user-entered baseline in years', () => {
    const entries = computeVehicleReminders(input({ manualReminders: [manualReminder()] }));
    const belt = entries.find((e) => e.kind === 'manual')!;
    // 2022-03-20 + 5 years = 2027-03-20.
    expect(belt.nextDue).toBe('2027-03-20');
    expect(belt.status).toBe('upcoming');
    expect(belt.customTitle).toBe('Correa de distribución');
    expect(belt.manualId).toBe(3);
    expect(belt.key).toBe('manual-3');
  });

  it('computes next due in weeks with exact seven-day steps', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 2, cadenceUnit: 'weeks' })],
      }),
    );
    const entry = entries.find((e) => e.kind === 'manual')!;
    // 2022-03-20 + 14 days = 2022-04-03.
    expect(entry.nextDue).toBe('2022-04-03');
  });

  it('computes next due in months and flags overdue with elapsed days', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2022-10-01',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.nextDue).toBe('2022-09-20');
    expect(belt.status).toBe('overdue');
    expect(belt.overdueDays).toBe(11);
  });

  it('on the exact target date the entry is due today — not yet overdue', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2022-09-20',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.nextDue).toBe('2022-09-20');
    expect(belt.status).toBe('upcoming');
    expect(belt.dueToday).toBe(true);
    expect(belt.overdueDays).toBeUndefined();
  });

  it('humanizes long overdue periods into calendar units', () => {
    // Target 2022-09-20, today 2023-07-29 → 10 months and 9 days, not "312 días".
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2023-07-29',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.overdueElapsed).toEqual({ years: 0, months: 10, days: 9 });
  });

  it('trims to the two most significant units beyond a year', () => {
    // Target 2022-09-20, today 2024-11-25 → 2 years and 2 months, days dropped.
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2024-11-25',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.overdueElapsed).toEqual({ years: 2, months: 2, days: 0 });
  });

  it('keeps plain days under a month and honors exact month boundaries', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2022-10-01',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.overdueElapsed).toEqual({ years: 0, months: 0, days: 11 });
    // Exactly one calendar month after the target (2022-09-20 → 2022-10-20):
    const exact = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2022-10-20',
      }),
    );
    expect(exact.find((e) => e.kind === 'manual')!.overdueElapsed).toEqual({
      years: 0,
      months: 1,
      days: 0,
    });
  });

  it('the day after the target the entry turns overdue with one elapsed day', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2022-09-21',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.status).toBe('overdue');
    expect(belt.overdueDays).toBe(1);
    expect(belt.dueToday).toBe(false);
  });

  it('a future target never reads as due today', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ cadenceValue: 6, cadenceUnit: 'months' })],
        today: '2022-09-19',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.status).toBe('upcoming');
    expect(belt.dueToday).toBe(false);
  });

  it('reports the missing baseline when no last-done date was entered', () => {
    const entries = computeVehicleReminders(
      input({ manualReminders: [manualReminder({ lastDoneAt: null })] }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.baselineMissing).toBe(true);
    expect(belt.nextDue).toBeUndefined();
  });

  it('without a linked record the entry carries no navigation target', () => {
    const entries = computeVehicleReminders(input({ manualReminders: [manualReminder()] }));
    expect(entries.find((e) => e.kind === 'manual')!.lastRecordId).toBeUndefined();
  });

  it('a linked record becomes the baseline: date, km and navigation target', () => {
    const record = {
      ...oilRecord,
      id: 77,
      performedAt: '2024-06-15',
      odometerKm: 210000,
    } as unknown as MaintenanceRecord;
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ lastRecordId: 77 })],
        linkedRecords: new Map([[77, record]]),
        today: '2026-06-01',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    // Linked baseline 2024-06-15 + 5 years = 2029-06-15 — NOT the user-entered 2022-03-20.
    expect(belt.nextDue).toBe('2029-06-15');
    expect(belt.lastDoneAt).toBe('2024-06-15');
    expect(belt.lastDoneKm).toBe(210000);
    expect(belt.lastRecordId).toBe(77);
  });

  it('the user-entered baseline survives when the linked record is gone', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [manualReminder({ lastRecordId: 999 })],
        linkedRecords: new Map(),
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.nextDue).toBe('2027-03-20');
    expect(belt.lastRecordId).toBeUndefined();
  });
});

describe('computeVehicleReminders — baseline origin', () => {
  it('started_now rows surface their origin for honest display', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [
          manualReminder({
            baselineOrigin: 'started_now',
            lastDoneAt: '2022-04-01',
            cadenceValue: 6,
            cadenceUnit: 'months',
          }),
        ],
        today: '2022-04-15',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.baselineOrigin).toBe('started_now');
    /* Same math as any baseline: start date + cadence. */
    expect(belt.nextDue).toBe('2022-10-01');
    expect(belt.status).toBe('upcoming');
  });

  it('a linked record dominates the origin even when started_now is set', () => {
    const record = {
      ...oilRecord,
      id: 77,
      performedAt: '2024-06-15',
    } as unknown as MaintenanceRecord;
    const entries = computeVehicleReminders(
      input({
        manualReminders: [
          manualReminder({ baselineOrigin: 'started_now', lastRecordId: 77, cadenceValue: 5 }),
        ],
        linkedRecords: new Map([[77, record]]),
        today: '2026-06-01',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.baselineOrigin).toBe('linked_record');
  });

  it('a legacy row with no link and no flag derives legacy', () => {
    const entries = computeVehicleReminders(input({ manualReminders: [manualReminder()] }));
    expect(entries.find((e) => e.kind === 'manual')!.baselineOrigin).toBe('legacy');
  });

  it('a stored none flag — a picker choice that no longer exists — derives unresolved', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [
          manualReminder({ baselineOrigin: 'none', lastDoneAt: null, lastDoneKm: null }),
        ],
      }),
    );
    expect(entries.find((e) => e.kind === 'manual')!.baselineOrigin).toBe('unresolved');
  });

  it('a virgin reminder — no link, no flag, no dates — derives unresolved', () => {
    const entries = computeVehicleReminders(
      input({ manualReminders: [manualReminder({ lastDoneAt: null, lastDoneKm: null })] }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.baselineOrigin).toBe('unresolved');
    expect(belt.baselineMissing).toBe(true);
  });
});

describe('computeVehicleReminders — postpone', () => {
  it('a future snooze suppresses overdue and reads as postponed', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [
          manualReminder({ cadenceValue: 6, cadenceUnit: 'months', postponedUntil: '2022-10-15' }),
        ],
        today: '2022-10-01',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.status).toBe('upcoming');
    expect(belt.postponedUntil).toBe('2022-10-15');
  });

  it('an expired snooze re-arms the overdue state', () => {
    const entries = computeVehicleReminders(
      input({
        manualReminders: [
          manualReminder({ cadenceValue: 6, cadenceUnit: 'months', postponedUntil: '2022-09-25' }),
        ],
        today: '2022-10-01',
      }),
    );
    const belt = entries.find((e) => e.kind === 'manual')!;
    expect(belt.status).toBe('overdue');
    expect(belt.postponedUntil).toBeUndefined();
  });

  it('snoozing works for synced kinds through the config flags', () => {
    const entries = computeVehicleReminders(
      input({
        today: '2026-07-12',
        reminderFlags: {
          oilPostponedUntil: '2026-07-20',
          levelCheckPostponedUntil: null,
        },
      }),
    );
    const oil = entries.find((e) => e.kind === 'oil')!;
    expect(oil.status).toBe('upcoming');
    expect(oil.postponedUntil).toBe('2026-07-20');
  });
});
