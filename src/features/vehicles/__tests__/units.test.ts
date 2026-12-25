import { describe, expect, it } from '@jest/globals';

import {
  KM_PER_MILE,
  convertOdometerText,
  distanceToKm,
  formatDistance,
  kmToDistance,
  parseUserNumber,
  toCanonicalKm,
} from '@/features/vehicles/units';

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

describe('convertOdometerText', () => {
  // Explicit documented tolerance: display rounding to 4 decimals keeps the
  // round-trip error well under 1 metre (0.001 km).
  const TOLERANCE_KM = 0.001;

  it('converts km to mi preserving the same physical distance', () => {
    const converted = convertOdometerText('275370', 'km', 'mi');
    const backToKm = distanceToKm(parseUserNumber(converted), 'mi');
    expect(Math.abs(backToKm - 275370)).toBeLessThan(TOLERANCE_KM);
    expect(converted).not.toBe('275370');
  });

  it('converts mi to km preserving the same physical distance', () => {
    const converted = convertOdometerText('171107', 'mi', 'km');
    const canonicalKm = distanceToKm(parseUserNumber(converted), 'km');
    expect(Math.abs(canonicalKm - distanceToKm(171107, 'mi'))).toBeLessThan(TOLERANCE_KM);
  });

  it('leaves the text unchanged when the unit does not change', () => {
    expect(convertOdometerText('275370', 'km', 'km')).toBe('275370');
    expect(convertOdometerText('100.5', 'mi', 'mi')).toBe('100.5');
  });

  it.each(['', '   '])('keeps the empty field empty ("%s")', (raw) => {
    expect(convertOdometerText(raw, 'km', 'mi')).toBe(raw);
    expect(convertOdometerText(raw, 'mi', 'km')).toBe(raw);
  });

  it.each(['abc', '-10', '1.2.3'])('preserves invalid text "%s" for validation', (raw) => {
    expect(convertOdometerText(raw, 'km', 'mi')).toBe(raw);
    expect(convertOdometerText(raw, 'mi', 'km')).toBe(raw);
  });

  it('supports decimal comma input', () => {
    const converted = convertOdometerText('1609,344', 'km', 'mi');
    expect(Math.abs(distanceToKm(parseUserNumber(converted), 'mi') - 1609.344)).toBeLessThan(
      TOLERANCE_KM,
    );
  });
});

describe('toCanonicalKm', () => {
  // Regression for the physical-acceptance residue: after km → mi → km the
  // stored value must be the exact canonical figure, not 5000.000062464001.
  it('returns the exact canonical km after a km → mi → km interval round-trip', () => {
    const displayedMi = convertOdometerText('5000', 'km', 'mi'); // "3106.856"
    expect(toCanonicalKm(parseUserNumber(displayedMi), 'mi')).toBe(5000);
  });

  it('returns the exact canonical km after a km → mi → km odometer round-trip', () => {
    const displayedMi = convertOdometerText('45000', 'km', 'mi'); // "27961.7037"
    expect(toCanonicalKm(parseUserNumber(displayedMi), 'mi')).toBe(45000);
  });

  it('persists exact canonical values for plain mile input', () => {
    expect(toCanonicalKm(10000, 'mi')).toBe(16093.44);
  });

  it.each([15000.5, 10000.567, 0.001])('keeps valid user decimals untouched (%s km)', (value) => {
    expect(toCanonicalKm(value, 'km')).toBe(value);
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
