import { afterEach, describe, expect, it, jest } from '@jest/globals';

import type { NewVehicle } from '@/features/vehicles/types';
import { convertOdometerText, distanceToKm } from '@/features/vehicles/units';
import {
  resolveVehicleOdometer,
  submitVehicleForm,
  validateVehicleInput,
  type VehicleFormValues,
} from '@/features/vehicles/validation';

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

/** Validated canonical data for `validForm`. */
function parsedVehicle(): NewVehicle {
  const result = validateVehicleInput(validForm);
  if (!result.success) throw new Error('fixture should be valid');
  return result.data;
}

afterEach(() => {
  jest.restoreAllMocks();
});

describe('submitVehicleForm', () => {
  it('persists the validated vehicle and reports success', async () => {
    const persist = jest.fn<(v: NewVehicle) => void>();
    const result = await submitVehicleForm(validForm, persist);

    expect(result).toEqual({ ok: true });
    expect(persist).toHaveBeenCalledWith(parsedVehicle());
  });

  it('reports field errors without calling persistence', async () => {
    const persist = jest.fn<(v: NewVehicle) => void>();
    const result = await submitVehicleForm({ ...validForm, make: '' }, persist);

    expect(result.ok).toBe(false);
    if (!result.ok && 'fieldErrors' in result) {
      expect(result.fieldErrors?.make).toBe('required');
    }
    expect(persist).not.toHaveBeenCalled();
  });

  it.each(['create', 'edit'])('reports a submit error when %s persistence fails', async () => {
    const logError = jest.spyOn(console, 'error').mockImplementation(() => {});
    const persist = jest.fn<(v: NewVehicle) => void>(() => {
      throw new Error('sqlite locked');
    });

    const result = await submitVehicleForm(validForm, persist);

    expect(result).toEqual({ ok: false, submitError: true });
    expect(logError).toHaveBeenCalled();
  });

  it('reports a submit error when persistence rejects asynchronously', async () => {
    const persist = jest.fn<(v: NewVehicle) => Promise<void>>(() =>
      Promise.reject(new Error('disk full')),
    );

    const result = await submitVehicleForm(validForm, persist);

    expect(result).toEqual({ ok: false, submitError: true });
  });

  it('leaves the form values untouched after a failure so they stay on screen', async () => {
    const values: VehicleFormValues = { ...validForm, notes: 'top-up due' };
    const snapshot = { ...values };
    const persist = jest.fn<(v: NewVehicle) => void>(() => {
      throw new Error('sqlite locked');
    });

    await submitVehicleForm(values, persist);

    expect(values).toEqual(snapshot);
  });

  it('allows a retry to succeed after a failed persistence', async () => {
    const persist = jest
      .fn<(v: NewVehicle) => void>()
      .mockImplementationOnce(() => {
        throw new Error('transient failure');
      })
      .mockImplementation(() => {});

    const first = await submitVehicleForm(validForm, persist);
    const retry = await submitVehicleForm(validForm, persist);

    expect(first).toEqual({ ok: false, submitError: true });
    expect(retry).toEqual({ ok: true });
    expect(persist).toHaveBeenCalledTimes(2);
  });
});

describe('resolveVehicleOdometer — canonical preservation on edit', () => {
  const storedKm = 275370.0238; // canonical value stored for a mi-preference vehicle

  it('keeps the stored odometer when only notes were edited', () => {
    const data = resolveVehicleOdometer(
      { ...parsedVehicle(), notes: 'new note' },
      { originalOdometerKm: storedKm, edited: false },
    );
    expect(data.odometerKm).toBe(storedKm);
    expect(data.notes).toBe('new note');
  });

  it('keeps the stored odometer when only the engine was edited', () => {
    const data = resolveVehicleOdometer(
      { ...parsedVehicle(), engine: '1.9' },
      { originalOdometerKm: storedKm, edited: false },
    );
    expect(data.odometerKm).toBe(storedKm);
  });

  it('keeps the same physical distance after a km → mi switch without editing', () => {
    // The form now displays the converted text in mi, but the untouched
    // canonical value must be preserved exactly — never re-parsed.
    const switched = validateVehicleInput({
      ...validForm,
      odometer: convertOdometerText('275370', 'km', 'mi'),
      preferredDistanceUnit: 'mi',
    });
    if (!switched.success) throw new Error('fixture should be valid');

    const data = resolveVehicleOdometer(switched.data, {
      originalOdometerKm: 275370,
      edited: false,
    });

    expect(data.odometerKm).toBe(275370);
    expect(data.preferredDistanceUnit).toBe('mi');
  });

  it('keeps the same physical distance after a mi → km switch without editing', () => {
    const switched = validateVehicleInput({
      ...validForm,
      odometer: convertOdometerText('171107', 'mi', 'km'),
      preferredDistanceUnit: 'km',
    });
    if (!switched.success) throw new Error('fixture should be valid');

    const data = resolveVehicleOdometer(switched.data, {
      originalOdometerKm: storedKm,
      edited: false,
    });

    expect(data.odometerKm).toBe(storedKm);
  });

  it('uses the newly validated value when the odometer was manually edited', () => {
    const data = resolveVehicleOdometer(parsedVehicle(), {
      originalOdometerKm: storedKm,
      edited: true,
    });
    expect(data.odometerKm).toBe(275370);
    expect(data.odometerKm).not.toBe(storedKm);
  });

  it('converts a manually edited value after a unit switch', async () => {
    // User switched km → mi and then typed 200000 mi.
    const result = await submitVehicleForm(
      { ...validForm, odometer: '200000', preferredDistanceUnit: 'mi' },
      jest.fn<(v: NewVehicle) => void>(),
      { originalOdometerKm: 275370, edited: true },
    );
    expect(result.ok).toBe(true);
  });

  it('end-to-end: switched unit + manual edit persists the converted value', async () => {
    let saved: NewVehicle | undefined;
    const persist = jest.fn((v: NewVehicle) => {
      saved = v;
    });

    await submitVehicleForm(
      { ...validForm, odometer: '200000', preferredDistanceUnit: 'mi' },
      persist,
      { originalOdometerKm: 275370, edited: true },
    );

    expect(saved?.odometerKm).toBeCloseTo(distanceToKm(200000, 'mi'), 6);
  });

  it('end-to-end: untouched odometer preserves the stored canonical value', async () => {
    // Explicit tolerance: exact preservation (0 km drift).
    let saved: NewVehicle | undefined;
    const persist = jest.fn((v: NewVehicle) => {
      saved = v;
    });

    await submitVehicleForm({ ...validForm, preferredDistanceUnit: 'mi' }, persist, {
      originalOdometerKm: storedKm,
      edited: false,
    });

    expect(saved?.odometerKm).toBe(storedKm);
    expect(saved?.preferredDistanceUnit).toBe('mi');
  });
});
