import { afterEach, describe, expect, it } from '@jest/globals';

import {
  formatCalendarDate,
  formatCurrency,
  formatDistanceKm,
  formatLiters,
  formatNumber,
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

  it.each(['America/Los_Angeles', 'Pacific/Auckland'])(
    'never shifts the calendar day in timezone %s',
    (timezone) => {
      process.env.TZ = timezone;

      expect(formatCalendarDate('2026-01-15', 'en')).toBe('Jan 15, 2026');
      expect(formatCalendarDate('2026-12-31', 'en')).toBe('Dec 31, 2026');
    },
  );
});
