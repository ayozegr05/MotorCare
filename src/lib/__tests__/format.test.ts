import { describe, expect, it } from '@jest/globals';

import { formatCurrency, formatDistanceKm, formatLiters, formatNumber } from '@/lib/format';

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

  it('formats currency in the given locale', () => {
    const formatted = formatCurrency(24.99, 'EUR', 'es');
    expect(formatted).toContain('24,99');
    expect(formatted).toContain('€');
  });
});
