import { describe, expect, it } from '@jest/globals';

import type { OilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import { addCalendarDays, computeOilSchedule } from '@/features/maintenance/oil-schedule';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import type { Vehicle } from '@/features/vehicles/types';

const vehicle: Vehicle = {
  id: 7,
  vehicleType: 'car',
  make: 'Mercedes-Benz',
  model: 'GLS',
  year: 2023,
  engine: '3.0',
  fuelType: 'petrol',
  odometerKm: 45000,
  preferredDistanceUnit: 'km',
  photoUri: null,
  notes: null,
  createdAt: '2025-01-01T00:00:00.000Z',
  updatedAt: '2025-01-01T00:00:00.000Z',
  archivedAt: null,
};

const oilRecord: MaintenanceRecord = {
  id: 9,
  vehicleId: 7,
  category: 'oil',
  performedAt: '2026-01-01',
  odometerKm: 44000,
  cost: null,
  provider: null,
  atWorkshop: null,
  serviceLocation: 'unknown',
  notes: null,
  oil: null,
  brakes: null,
  tires: null,
  parts: null,
  createdAt: '2026-01-01T10:00:00.000Z',
  updatedAt: '2026-01-01T10:00:00.000Z',
};

const fullConfig: OilMaintenanceConfig = {
  oilType: null,
  oilChangeKm: 15000,
  oilChangeDays: 365,
  levelCheckKm: 5000,
  levelCheckDays: 90,
};

function schedule(overrides: Partial<Parameters<typeof computeOilSchedule>[0]> = {}) {
  return computeOilSchedule({
    vehicle,
    config: fullConfig,
    lastOilRecord: oilRecord,
    currentOdometerKm: 45000,
    today: '2026-02-01',
    ...overrides,
  });
}

describe('computeOilSchedule', () => {
  it('computes km targets from the last oil record baseline', () => {
    const result = schedule();

    // 44.000 + 15.000 → due at 59.000 km; current 45.000 → up to date.
    expect(result.oilChangeKm).toEqual({ status: 'ok', targetKm: 59000 });
    // 44.000 + 5.000 → due at 49.000 km.
    expect(result.levelCheckKm).toEqual({ status: 'ok', targetKm: 49000 });
  });

  it('computes date targets from the last oil record calendar day', () => {
    const result = schedule();

    // 2026-01-01 + 365 → 2027-01-01; today 2026-02-01 → up to date.
    expect(result.oilChangeDays).toEqual({ status: 'ok', targetDate: '2027-01-01' });
    // 2026-01-01 + 90 → 2026-04-01.
    expect(result.levelCheckDays).toEqual({ status: 'ok', targetDate: '2026-04-01' });
  });

  it('marks km criteria due when the current odometer reaches the target', () => {
    expect(schedule({ currentOdometerKm: 59000 }).oilChangeKm.status).toBe('due');
    expect(schedule({ currentOdometerKm: 60000 }).oilChangeKm.status).toBe('due');
    expect(schedule({ currentOdometerKm: 58999 }).oilChangeKm.status).toBe('ok');
  });

  it('marks day criteria due only once the target date has passed', () => {
    // Target date is 2027-01-01: that day it is due TODAY, not yet overdue.
    expect(schedule({ today: '2027-01-01' }).oilChangeDays.status).toBe('ok');
    expect(schedule({ today: '2027-01-02' }).oilChangeDays.status).toBe('due');
    expect(schedule({ today: '2027-02-15' }).oilChangeDays.status).toBe('due');
    expect(schedule({ today: '2026-12-31' }).oilChangeDays.status).toBe('ok');
  });

  it('evaluates the four criteria independently', () => {
    const result = schedule({
      config: {
        oilType: null,
        oilChangeKm: 1000,
        oilChangeDays: 365,
        levelCheckKm: null,
        levelCheckDays: 10,
      },
      currentOdometerKm: 45000,
      today: '2026-02-01',
    });

    // 44.000 + 1.000 → due at 45.000 → vencido.
    expect(result.oilChangeKm.status).toBe('due');
    expect(result.oilChangeDays.status).toBe('ok');
    expect(result.levelCheckKm.status).toBe('unconfigured');
    // 2026-01-01 + 10 → 2026-01-11 → vencido.
    expect(result.levelCheckDays.status).toBe('due');
  });

  it('leaves every criterion unconfigured without config', () => {
    const result = schedule({ config: null });
    for (const criterion of Object.values(result)) {
      expect(criterion.status).toBe('unconfigured');
    }
  });

  it('marks configured criteria unknown when no oil record exists', () => {
    const result = schedule({ lastOilRecord: null });
    expect(result.oilChangeKm).toEqual({ status: 'unknown' });
    expect(result.oilChangeDays).toEqual({ status: 'unknown' });
    expect(result.levelCheckKm).toEqual({ status: 'unknown' });
    expect(result.levelCheckDays).toEqual({ status: 'unknown' });
    // No fabricated targets.
    expect(result.oilChangeKm.targetKm).toBeUndefined();
    expect(result.oilChangeDays.targetDate).toBeUndefined();
  });

  it('leaves km criteria unknown when the oil record has no odometer', () => {
    const result = schedule({ lastOilRecord: { ...oilRecord, odometerKm: null } });
    expect(result.oilChangeKm).toEqual({ status: 'unknown' });
    expect(result.levelCheckKm).toEqual({ status: 'unknown' });
    // Date criteria still compute — the record has a calendar day.
    expect(result.oilChangeDays.status).toBe('ok');
    expect(result.levelCheckDays.status).toBe('ok');
  });

  it('mixes unconfigured and computed criteria honestly', () => {
    const result = schedule({
      config: {
        oilType: null,
        oilChangeKm: null,
        oilChangeDays: 365,
        levelCheckKm: null,
        levelCheckDays: null,
      },
    });
    expect(result.oilChangeKm.status).toBe('unconfigured');
    expect(result.oilChangeDays).toEqual({ status: 'ok', targetDate: '2027-01-01' });
    expect(result.levelCheckKm.status).toBe('unconfigured');
    expect(result.levelCheckDays.status).toBe('unconfigured');
  });

  it('works on canonical km regardless of the vehicle unit', () => {
    // Same physical odometer expressed after a unit switch: nothing changes.
    const inMiles = schedule({
      vehicle: { ...vehicle, preferredDistanceUnit: 'mi' },
      currentOdometerKm: 45000,
    });
    expect(inMiles.oilChangeKm).toEqual({ status: 'ok', targetKm: 59000 });
  });

  it('is deterministic for a given injected today', () => {
    const a = schedule();
    const b = schedule();
    expect(a).toEqual(b);
  });
});

describe('addCalendarDays', () => {
  it('adds days across month and year boundaries in UTC', () => {
    expect(addCalendarDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addCalendarDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addCalendarDays('2024-02-28', 1)).toBe('2024-02-29');
    expect(addCalendarDays('2025-02-28', 1)).toBe('2025-03-01');
  });

  it('normalizes an ISO datetime baseline to its calendar day', () => {
    expect(addCalendarDays('2026-01-01T23:30:00.000Z', 90)).toBe('2026-04-01');
  });
});
