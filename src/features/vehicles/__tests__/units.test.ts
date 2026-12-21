import { describe, expect, it } from '@jest/globals';

import { KM_PER_MILE, distanceToKm, formatDistance, kmToDistance } from '@/features/vehicles/units';

describe('distance conversion', () => {
  it('converts miles to canonical kilometres with the exact factor', () => {
    expect(distanceToKm(1, 'mi')).toBeCloseTo(1.609344, 9);
    expect(distanceToKm(171107, 'mi')).toBeCloseTo(171107 * KM_PER_MILE, 6);
  });

  it('passes kilometres through unchanged', () => {
    expect(distanceToKm(275370, 'km')).toBe(275370);
  });

  it('converts canonical kilometres back to miles', () => {
    expect(kmToDistance(KM_PER_MILE, 'mi')).toBeCloseTo(1, 9);
    expect(kmToDistance(275370, 'mi')).toBeCloseTo(275370 / KM_PER_MILE, 6);
  });

  it('preserves round-trip precision within tolerance', () => {
    // Documented tolerance: 1e-6 absolute — well below any visible odometer
    // digit (values display with no decimals).
    for (const value of [0, 1, 1234.5, 275370]) {
      expect(kmToDistance(distanceToKm(value, 'mi'), 'mi')).toBeCloseTo(value, 6);
      expect(distanceToKm(kmToDistance(value, 'mi'), 'mi')).toBeCloseTo(value, 6);
    }
  });
});

describe('formatDistance', () => {
  it('displays kilometres in the selected unit', () => {
    expect(formatDistance(275370, 'km', 'en')).toBe('275,370 km');
    expect(formatDistance(275370, 'km', 'es')).toBe('275.370 km');
  });

  it('displays converted miles when the vehicle prefers mi', () => {
    const formatted = formatDistance(275370, 'mi', 'en');
    expect(formatted.endsWith(' mi')).toBe(true);
    expect(formatted).toContain('171,107');
  });
});
