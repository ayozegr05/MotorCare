import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { NewMaintenanceRecord } from '@/features/maintenance/types';
import {
  isValidISODate,
  submitMaintenanceForm,
  validateMaintenanceInput,
  type MaintenanceFormValues,
} from '@/features/maintenance/validation';
import { distanceToKm } from '@/features/vehicles/units';

const validForm: MaintenanceFormValues = {
  category: 'oil',
  performedAt: '2026-01-15',
  odometer: '45000',
  cost: '89.90',
  provider: 'Taller Norte',
  notes: 'Oil + filter',
  oilType: '',
  oilFilter: '',
  oilLiters: '',
};

afterEach(() => {
  jest.restoreAllMocks();
});

describe('isValidISODate', () => {
  it.each(['2026-01-15', '2024-02-29', '1999-12-31'])('accepts %s', (date) => {
    expect(isValidISODate(date)).toBe(true);
  });

  it.each([
    '15/01/2026',
    '2026-1-5',
    '2026-13-01',
    '2026-02-30',
    '2023-02-29',
    '2026-00-10',
    'not a date',
    '',
  ])('rejects %s', (date) => {
    expect(isValidISODate(date)).toBe(false);
  });
});

describe('validateMaintenanceInput', () => {
  it('returns canonical data for a complete form', () => {
    const result = validateMaintenanceInput(validForm, 7, 'km');

    expect(result).toEqual({
      success: true,
      data: {
        vehicleId: 7,
        category: 'oil',
        performedAt: '2026-01-15',
        odometerKm: 45000,
        cost: 89.9,
        provider: 'Taller Norte',
        notes: 'Oil + filter',
        oil: { oilType: null, oilFilter: null, liters: null },
      },
    });
  });

  it('converts the odometer from miles to canonical kilometres', () => {
    const result = validateMaintenanceInput({ ...validForm, odometer: '100' }, 7, 'mi');

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.odometerKm).toBeCloseTo(distanceToKm(100, 'mi'), 6);
  });

  it('stores null for empty optional fields', () => {
    const result = validateMaintenanceInput(
      {
        category: 'inspection',
        performedAt: '2026-01-15',
        odometer: '',
        cost: '',
        provider: '',
        notes: '',
        oilType: '',
        oilFilter: '',
        oilLiters: '',
      },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.odometerKm).toBeNull();
    expect(result.data.cost).toBeNull();
    expect(result.data.provider).toBeNull();
    expect(result.data.notes).toBeNull();
    expect(result.data.oil).toBeNull();
  });

  it('trims optional text fields', () => {
    const result = validateMaintenanceInput(
      { ...validForm, provider: '  Taller Norte  ', notes: '   ' },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.provider).toBe('Taller Norte');
    expect(result.data.notes).toBeNull();
  });

  it('rejects an unknown category', () => {
    const result = validateMaintenanceInput({ ...validForm, category: 'turbo' }, 7, 'km');

    expect(result).toEqual({ success: false, errors: { category: 'invalidCategory' } });
  });

  it('requires the date', () => {
    const result = validateMaintenanceInput({ ...validForm, performedAt: '  ' }, 7, 'km');

    expect(result).toEqual({ success: false, errors: { performedAt: 'required' } });
  });

  it('passes a hyphenated YYYY-MM-DD date through to the canonical record', () => {
    // Regression: the Android keyboard previously could not type '-', so a
    // valid date could never reach validation. '2026-01-15' must succeed
    // and be stored verbatim as an ISO-8601 calendar date.
    const result = validateMaintenanceInput({ ...validForm, performedAt: '2026-01-15' }, 7, 'km');

    if (!result.success) throw new Error('hyphenated date should be valid');
    expect(result.data.performedAt).toBe('2026-01-15');
  });

  it.each(['15/01/2026', '2026-02-30', 'tomorrow'])('rejects invalid date "%s"', (performedAt) => {
    const result = validateMaintenanceInput({ ...validForm, performedAt }, 7, 'km');

    expect(result).toEqual({ success: false, errors: { performedAt: 'invalidDate' } });
  });

  it.each(['-1', 'abc'])('rejects invalid odometer "%s"', (odometer) => {
    const result = validateMaintenanceInput({ ...validForm, odometer }, 7, 'km');

    expect(result).toEqual({ success: false, errors: { odometer: 'invalidOdometer' } });
  });

  it.each(['-0.01', 'abc'])('rejects invalid cost "%s"', (cost) => {
    const result = validateMaintenanceInput({ ...validForm, cost }, 7, 'km');

    expect(result).toEqual({ success: false, errors: { cost: 'invalidCost' } });
  });

  it('accepts a free (zero-cost) maintenance', () => {
    const result = validateMaintenanceInput({ ...validForm, cost: '0' }, 7, 'km');

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.cost).toBe(0);
  });

  it('maps oil fields only for the oil category', () => {
    const result = validateMaintenanceInput(
      { ...validForm, oilType: '5W-30', oilFilter: 'Bosch P7157', oilLiters: '4.5' },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.oil).toEqual({
      oilType: '5W-30',
      oilFilter: 'Bosch P7157',
      liters: 4.5,
    });
  });

  it('produces an all-null oil object for oil records without details', () => {
    const result = validateMaintenanceInput(validForm, 7, 'km');

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.oil).toEqual({ oilType: null, oilFilter: null, liters: null });
  });

  it('drops oil fields for non-oil categories', () => {
    const result = validateMaintenanceInput(
      { ...validForm, category: 'brakes', oilType: '5W-30', oilLiters: '4' },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.oil).toBeNull();
  });

  it.each(['-0.5', 'abc'])('rejects invalid liters "%s"', (oilLiters) => {
    const result = validateMaintenanceInput({ ...validForm, oilLiters }, 7, 'km');

    expect(result).toEqual({ success: false, errors: { oilLiters: 'invalidLiters' } });
  });

  it('reports multiple field errors at once', () => {
    const result = validateMaintenanceInput(
      {
        category: 'turbo',
        performedAt: 'nope',
        odometer: '-5',
        cost: '-1',
        provider: '',
        notes: '',
        oilType: '',
        oilFilter: '',
        oilLiters: '',
      },
      7,
      'km',
    );

    expect(result).toEqual({
      success: false,
      errors: {
        category: 'invalidCategory',
        performedAt: 'invalidDate',
        odometer: 'invalidOdometer',
        cost: 'invalidCost',
      },
    });
  });
});

describe('submitMaintenanceForm', () => {
  it('persists the validated record and reports success', async () => {
    const persist = jest.fn<(r: NewMaintenanceRecord) => void>();
    const result = await submitMaintenanceForm(validForm, 7, 'km', persist);

    expect(result).toEqual({ ok: true });
    expect(persist).toHaveBeenCalledWith({
      vehicleId: 7,
      category: 'oil',
      performedAt: '2026-01-15',
      odometerKm: 45000,
      cost: 89.9,
      provider: 'Taller Norte',
      notes: 'Oil + filter',
      oil: { oilType: null, oilFilter: null, liters: null },
    });
  });

  it('reports field errors without calling persistence', async () => {
    const persist = jest.fn<(r: NewMaintenanceRecord) => void>();
    const result = await submitMaintenanceForm({ ...validForm, performedAt: '' }, 7, 'km', persist);

    expect(result.ok).toBe(false);
    if (!result.ok && 'fieldErrors' in result) {
      expect(result.fieldErrors?.performedAt).toBe('required');
    }
    expect(persist).not.toHaveBeenCalled();
  });

  it('reports a submit error when persistence fails and keeps the form values', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const values: MaintenanceFormValues = { ...validForm };
    const snapshot = { ...values };
    const persist = jest.fn<(r: NewMaintenanceRecord) => void>(() => {
      throw new Error('sqlite locked');
    });

    const result = await submitMaintenanceForm(values, 7, 'km', persist);

    expect(result).toEqual({ ok: false, submitError: true });
    expect(logError).toHaveBeenCalled();
    expect(values).toEqual(snapshot);
  });

  it('allows a retry to succeed after a failed persistence', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const persist = jest
      .fn<(r: NewMaintenanceRecord) => void>()
      .mockImplementationOnce(() => {
        throw new Error('transient failure');
      })
      .mockImplementation(() => {});

    const first = await submitMaintenanceForm(validForm, 7, 'km', persist);
    const retry = await submitMaintenanceForm(validForm, 7, 'km', persist);

    expect(first).toEqual({ ok: false, submitError: true });
    expect(retry).toEqual({ ok: true });
    expect(persist).toHaveBeenCalledTimes(2);
  });
});
