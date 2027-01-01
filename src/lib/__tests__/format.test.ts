import { afterEach, describe, expect, it, jest } from '@jest/globals';

import {
  formatCalendarDate,
  formatCalendarDateShort,
  formatCurrency,
  formatDistanceKm,
  formatLiters,
  formatMonthName,
  formatNumber,
  localCalendarDate,
} from '@/lib/format';

describe('format helpers', () => {
  it('formats numbers per locale', () => {
    expect(formatNumber(275370, 'es')).toBe('275.370');
    expect(formatNumber(275370, 'en')).toBe('275,370');
  });

  it('formats distances in kilometres', () => {
    expect(formatDistanceKm(275370, 'en')).toBe('275,370 km');
  });

  it('formats litres with decimals', () => {
    expect(formatLiters(0.5, 'en')).toBe('0.5 L');
  });

  it('formats month names capitalised per locale', () => {
    expect(formatMonthName(12, 'es')).toBe('Diciembre');
    expect(formatMonthName(12, 'en')).toBe('December');
    expect(formatMonthName(1, 'es')).toBe('Enero');
  });

  it('keeps decimal litres per locale (card and detail presentation)', () => {
    expect(formatLiters(4.5, 'es')).toBe('4,5 L');
    expect(formatLiters(4.5, 'en')).toBe('4.5 L');
    expect(formatLiters(6.2, 'es')).toBe('6,2 L');
    expect(formatLiters(6.2, 'en')).toBe('6.2 L');
  });

  it('formats currency in the given locale', () => {
    const formatted = formatCurrency(24.99, 'EUR', 'es');
    expect(formatted).toContain('24,99');
    expect(formatted).toContain('€');
  });
});

describe('formatCalendarDate', () => {
  const originalTz = process.env.TZ;

  afterEach(() => {
    process.env.TZ = originalTz;
  });

  it('formats an ISO calendar date per locale', () => {
    expect(formatCalendarDate('2026-01-15', 'en')).toBe('Jan 15, 2026');
    expect(formatCalendarDate('2026-01-15', 'es')).toBe('15 ene 2026');
  });

  it('shows the same calendar day in both languages for one ISO value', () => {
    // Regression: the same persisted YYYY-MM-DD must render the same day in
    // ES and EN — no day drift between locales.
    expect(formatCalendarDate('2026-12-20', 'es')).toBe('20 dic 2026');
    expect(formatCalendarDate('2026-12-20', 'en')).toBe('Dec 20, 2026');
  });

  it.each(['America/Los_Angeles', 'Pacific/Auckland'])(
    'never shifts the calendar day in timezone %s',
    (timezone) => {
      process.env.TZ = timezone;

      expect(formatCalendarDate('2026-01-15', 'en')).toBe('Jan 15, 2026');
      expect(formatCalendarDate('2026-12-31', 'en')).toBe('Dec 31, 2026');
    },
  );
});

describe('formatCalendarDateShort', () => {
  it('formats an ISO calendar date as numeric DD/MM/YYYY per locale', () => {
    expect(formatCalendarDateShort('2026-12-22', 'es')).toBe('22/12/2026');
    expect(formatCalendarDateShort('2026-12-22', 'en')).toBe('12/22/2026');
  });
});

describe('localCalendarDate', () => {
  it('returns the local calendar date as YYYY-MM-DD', () => {
    expect(localCalendarDate(new Date(2026, 11, 20, 12, 0, 0))).toBe('2026-12-20');
  });

  it('follows the local day boundary', () => {
    // Same local day at any hour stays the same; crossing local midnight
    // advances to the next day.
    expect(localCalendarDate(new Date(2026, 11, 20, 0, 0, 0))).toBe('2026-12-20');
    expect(localCalendarDate(new Date(2026, 11, 20, 23, 59, 59))).toBe('2026-12-20');
    expect(localCalendarDate(new Date(2026, 11, 21, 0, 0, 0))).toBe('2026-12-21');
  });

  it('pads single-digit months and days', () => {
    expect(localCalendarDate(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localCalendarDate(new Date(2026, 9, 9))).toBe('2026-10-09');
  });

  it('reads local date components, not the UTC ISO string', () => {
    // Regression: `toISOString().slice(0, 10)` yields the UTC day, which can
    // differ from the local day near midnight. The helper must not use it.
    const spy = jest.spyOn(Date.prototype, 'toISOString');
    try {
      expect(localCalendarDate(new Date(2026, 11, 20, 12, 0, 0))).toBe('2026-12-20');
      expect(spy).not.toHaveBeenCalled();
    } finally {
      spy.mockRestore();
    }
  });

  it('returns the local day when it differs from the UTC day', () => {
    // Regression: deterministic UTC/local divergence. The injected Date claims
    // UTC day 2026-12-20 but local day 2026-12-21 — the result must follow the
    // local getters, not the ISO prefix.
    const date = new Date(2026, 11, 21, 0, 30, 0);
    const fullYearSpy = jest.spyOn(date, 'getFullYear').mockReturnValue(2026);
    const monthSpy = jest.spyOn(date, 'getMonth').mockReturnValue(11);
    const daySpy = jest.spyOn(date, 'getDate').mockReturnValue(21);
    const isoSpy = jest.spyOn(date, 'toISOString').mockReturnValue('2026-12-20T23:30:00.000Z');
    try {
      expect(date.toISOString().slice(0, 10)).toBe('2026-12-20');
      expect(localCalendarDate(date)).toBe('2026-12-21');
      expect(localCalendarDate(date)).not.toBe(date.toISOString().slice(0, 10));
      expect(fullYearSpy).toHaveBeenCalled();
      expect(monthSpy).toHaveBeenCalled();
      expect(daySpy).toHaveBeenCalled();
    } finally {
      fullYearSpy.mockRestore();
      monthSpy.mockRestore();
      daySpy.mockRestore();
      isoSpy.mockRestore();
    }
  });
});
