import { describe, expect, it } from '@jest/globals';

import { convertOdometerText } from '@/features/vehicles/units';
import { validateVehicleInput, type VehicleFormValues } from '@/features/vehicles/validation';

const validForm: VehicleFormValues = {
  vehicleType: 'car',
  make: 'SEAT',
  model: 'Ibiza 6K',
  year: '1996',
  engine: '1.4',
  fuelType: 'petrol',
  odometer: '275370',
  preferredDistanceUnit: 'km',
};

function validate(values: Partial<VehicleFormValues> = {}, maxYear?: number) {
  return validateVehicleInput({ ...validForm, ...values }, maxYear);
}

describe('validateVehicleInput', () => {
  it('accepts a fully valid form and returns canonical data', () => {
    const result = validate();
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.odometerKm).toBe(275370);
      expect(result.data.year).toBe(1996);
      expect(result.data.photoUri).toBeNull();
      expect(result.data.notes).toBeNull();
    }
  });

  it.each(['make', 'model', 'engine'] as const)('rejects an empty %s', (field) => {
    const result = validate({ [field]: '   ' });
    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.errors[field]).toBe('required');
    }
  });

  it('trims required text fields', () => {
    const result = validate({ make: '  SEAT  ' });
    expect(result.success && result.data.make).toBe('SEAT');
  });

  it.each(['truck', 'van', ''])('rejects vehicle type "%s"', (vehicleType) => {
    const result = validate({ vehicleType });
    expect(!result.success && result.errors.vehicleType).toBe('invalidVehicleType');
  });

  it.each(['car', 'motorcycle'])('accepts vehicle type "%s"', (vehicleType) => {
    expect(validate({ vehicleType }).success).toBe(true);
  });

  it.each(['gas', 'gpl', ''])('rejects fuel type "%s"', (fuelType) => {
    const result = validate({ fuelType });
    expect(!result.success && result.errors.fuelType).toBe('invalidFuelType');
  });

  it.each(['petrol', 'diesel', 'hybrid', 'electric', 'other', 'unknown'])(
    'accepts fuel type "%s"',
    (fuelType) => {
      expect(validate({ fuelType }).success).toBe(true);
    },
  );

  it.each(['1850', 'abc', '1996.5', ''])('rejects year "%s"', (year) => {
    const result = validate({ year });
    expect(!result.success && result.errors.year).toBe('invalidYear');
  });

  it('rejects a year beyond the allowed maximum', () => {
    expect(validate({ year: '2021' }, 2020).success).toBe(false);
    expect(validate({ year: '2020' }, 2020).success).toBe(true);
  });

  it.each(['-1', 'abc', ''])('rejects odometer "%s"', (odometer) => {
    const result = validate({ odometer });
    expect(!result.success && result.errors.odometer).toBe('invalidOdometer');
  });

  it('accepts a decimal comma in the odometer', () => {
    const result = validate({ odometer: '1,5' });
    expect(result.success && result.data.odometerKm).toBe(1.5);
  });

  it('rejects an invalid distance unit', () => {
    const result = validate({ preferredDistanceUnit: 'yards' });
    expect(!result.success && result.errors.preferredDistanceUnit).toBe('invalidDistanceUnit');
  });

  it('converts miles to canonical kilometres before persistence', () => {
    const result = validate({ odometer: '1000', preferredDistanceUnit: 'mi' });
    expect(result.success && result.data.odometerKm).toBeCloseTo(1609.344, 6);
    expect(result.success && result.data.preferredDistanceUnit).toBe('mi');
  });

  it('normalizes blank optional fields to null instead of storing placeholders', () => {
    const result = validate({ notes: '   ', photoUri: '' });
    expect(result.success && result.data.notes).toBeNull();
    expect(result.success && result.data.photoUri).toBeNull();
  });

  it('persists the same canonical odometer after a km → mi unit switch', () => {
    // Regression for the unit-switch data-integrity bug: the displayed text
    // must be converted, not reinterpreted in the new unit.
    const switchedText = convertOdometerText('275370', 'km', 'mi');
    const result = validate({ odometer: switchedText, preferredDistanceUnit: 'mi' });
    expect(result.success).toBe(true);
    if (result.success) {
      // Same physical distance: explicit tolerance of 1 metre.
      expect(Math.abs(result.data.odometerKm - 275370)).toBeLessThan(0.001);
    }
  });

  it('persists the same canonical odometer after a mi → km unit switch', () => {
    const originalKm = 275370.0238; // canonical value of a vehicle stored in mi
    const switchedText = convertOdometerText('171107', 'mi', 'km');
    const result = validate({ odometer: switchedText, preferredDistanceUnit: 'km' });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(Math.abs(result.data.odometerKm - originalKm)).toBeLessThan(0.001);
    }
  });

  it('collects multiple field errors at once', () => {
    const result = validate({ make: '', year: 'abc', odometer: '-5' });
    expect(!result.success && Object.keys(result.errors)).toEqual(
      expect.arrayContaining(['make', 'year', 'odometer']),
    );
  });
});
