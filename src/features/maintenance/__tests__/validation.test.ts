import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { MaintenanceRecord, NewMaintenanceRecord } from '@/features/maintenance/types';
import {
  isValidISODate,
  maintenanceRecordToFormValues,
  submitMaintenanceForm,
  validateMaintenanceInput,
  type MaintenanceFormValues,
} from '@/features/maintenance/validation';

const validForm: MaintenanceFormValues = {
  category: 'oil',
  performedAt: '2026-01-15',
  odometer: '45000',
  cost: '89.90',
  provider: 'Taller Norte',
  atWorkshop: false,
  serviceLocation: 'unknown',
  notes: 'Oil + filter',
  oilType: '',
  oilFilter: '',
  oilFilterIncluded: false,
  oilLiters: '',
  brakeWork: [],
  brakeAxle: null,
  tireWork: [],
  tirePositions: [],
  tireBrand: '',
  tireSize: '',
  partComponents: [],
  partCustom: '',
  partWorks: [],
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
        atWorkshop: null,
        serviceLocation: 'unknown',
        notes: 'Oil + filter',
        oil: { oilType: null, oilFilter: null, oilFilterIncluded: false, liters: null },
        brakes: null,
        tires: null,
        parts: null,
      },
    });
  });

  it('converts the odometer from miles to canonical kilometres', () => {
    const result = validateMaintenanceInput({ ...validForm, odometer: '100' }, 7, 'mi');

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.odometerKm).toBe(160.934);
  });

  it('stores null for empty optional fields', () => {
    const result = validateMaintenanceInput(
      {
        category: 'inspection',
        performedAt: '2026-01-15',
        odometer: '',
        cost: '',
        provider: '',
        atWorkshop: false,
        serviceLocation: 'unknown',
        notes: '',
        oilType: '',
        oilFilter: '',
        oilFilterIncluded: false,
        oilLiters: '',
        brakeWork: [],
        brakeAxle: null,
        tireWork: [],
        tirePositions: [],
        tireBrand: '',
        tireSize: '',
        partComponents: [],
        partCustom: '',
        partWorks: [],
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

  it('accepts the legacy "other" category so its records stay editable', () => {
    const result = validateMaintenanceInput({ ...validForm, category: 'other' }, 7, 'km');

    if (!result.success) throw new Error('legacy "other" should validate');
    expect(result.data.category).toBe('other');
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
      oilFilterIncluded: false,
      liters: 4.5,
    });
  });

  it('normalizes the oil type to uppercase on save', () => {
    const result = validateMaintenanceInput({ ...validForm, oilType: ' 10w40 ' }, 7, 'km');

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.oil?.oilType).toBe('10W40');
  });

  it('produces an all-null oil object for oil records without details', () => {
    const result = validateMaintenanceInput(validForm, 7, 'km');

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.oil).toEqual({
      oilType: null,
      oilFilter: null,
      oilFilterIncluded: false,
      liters: null,
    });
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

  it.each([
    [true, true],
    [false, false],
    [null, null],
  ])('parts records keep the explicit atWorkshop state %s as %s', (input, expected) => {
    const result = validateMaintenanceInput(
      {
        ...validForm,
        category: 'parts',
        atWorkshop: input,
        partComponents: ['battery'],
        partWorks: ['change'],
      },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.atWorkshop).toBe(expected);
  });

  it('nulls atWorkshop for non-parts categories', () => {
    const result = validateMaintenanceInput(
      { ...validForm, category: 'oil', atWorkshop: true },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.atWorkshop).toBeNull();
  });

  it('reports multiple field errors at once', () => {
    const result = validateMaintenanceInput(
      {
        category: 'turbo',
        performedAt: 'nope',
        odometer: '-5',
        cost: '-1',
        provider: '',
        atWorkshop: false,
        serviceLocation: 'unknown',
        notes: '',
        oilType: '',
        oilFilter: '',
        oilFilterIncluded: false,
        oilLiters: '',
        brakeWork: [],
        brakeAxle: null,
        tireWork: [],
        tirePositions: [],
        tireBrand: '',
        tireSize: '',
        partComponents: [],
        partCustom: '',
        partWorks: [],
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

  it('requires the component and the work for parts records', () => {
    const result = validateMaintenanceInput(
      { ...validForm, category: 'parts', partComponents: [], partWorks: [] },
      7,
      'km',
    );

    expect(result).toEqual({
      success: false,
      errors: { partComponents: 'required', partWorks: 'required' },
    });
  });

  it('produces parts details with the selected location', () => {
    const result = validateMaintenanceInput(
      {
        ...validForm,
        category: 'parts',
        partComponents: ['battery'],
        partWorks: ['change'],
        serviceLocation: 'workshop',
      },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.parts).toEqual({ components: ['battery'], works: ['change'] });
    expect(result.data.serviceLocation).toBe('workshop');
  });

  it('keeps a custom part component verbatim', () => {
    const result = validateMaintenanceInput(
      {
        ...validForm,
        category: 'parts',
        partCustom: '  Alternador Bosch  ',
        partComponents: [],
        partWorks: ['repair'],
      },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.parts?.components).toEqual(['Alternador Bosch']);
  });

  it('drops part details for non-parts categories', () => {
    const result = validateMaintenanceInput(
      { ...validForm, category: 'oil', partComponents: ['battery'], partWorks: ['change'] },
      7,
      'km',
    );

    if (!result.success) throw new Error('fixture should be valid');
    expect(result.data.parts).toBeNull();
  });
});

describe('maintenanceRecordToFormValues', () => {
  const record: MaintenanceRecord = {
    id: 9,
    vehicleId: 7,
    category: 'oil',
    performedAt: '2026-01-15',
    odometerKm: 45000,
    cost: 89.9,
    provider: 'Taller Norte',
    atWorkshop: null,
    serviceLocation: 'unknown',
    notes: 'Oil + filter',
    oil: { oilType: '5W-30', oilFilter: 'Bosch P7157', oilFilterIncluded: null, liters: 4.5 },
    brakes: null,
    tires: null,
    parts: null,
    createdAt: '2026-01-15T10:00:00.000Z',
    updatedAt: '2026-01-15T10:00:00.000Z',
  };

  it('pre-fills the stored oil filter text verbatim', () => {
    expect(maintenanceRecordToFormValues(record, 'km').oilFilter).toBe('Bosch P7157');
  });

  it.each([
    [true, true],
    [false, false],
    [null, true],
  ])(
    'pre-fills oilFilterIncluded %s as %s — legacy text checks the box, explicit false does not',
    (stored, expected) => {
      const values = maintenanceRecordToFormValues(
        { ...record, oil: { ...record.oil!, oilFilterIncluded: stored } },
        'km',
      );
      expect(values.oilFilterIncluded).toBe(expected);
    },
  );

  it('pre-fills the checkbox unchecked with no flag and no legacy text', () => {
    const values = maintenanceRecordToFormValues(
      { ...record, oil: { ...record.oil!, oilFilter: null, oilFilterIncluded: null } },
      'km',
    );
    expect(values.oilFilterIncluded).toBe(false);
  });

  it.each([
    [true, true],
    [false, false],
    [null, null],
  ])('pre-fills atWorkshop %s as %s — never collapsing NULL to false', (stored, expected) => {
    const values = maintenanceRecordToFormValues(
      { ...record, category: 'parts', atWorkshop: stored },
      'km',
    );
    expect(values.atWorkshop).toBe(expected);
  });

  it('keeps the legacy "other" category in the pre-fill', () => {
    expect(maintenanceRecordToFormValues({ ...record, category: 'other' }, 'km').category).toBe(
      'other',
    );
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
      atWorkshop: null,
      serviceLocation: 'unknown',
      notes: 'Oil + filter',
      oil: { oilType: null, oilFilter: null, oilFilterIncluded: false, liters: null },
      brakes: null,
      tires: null,
      parts: null,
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
