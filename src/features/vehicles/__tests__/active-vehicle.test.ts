import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  clearActiveVehicleId,
  ensureActiveVehicleId,
  loadActiveVehicleId,
  resolveActiveVehicleId,
  saveActiveVehicleId,
} from '@/features/vehicles/active-vehicle';
import type { VehicleDatabase } from '@/features/vehicles/repository';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- official jest mock entry point
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const KEY = '@motorcare/active-vehicle-id';

function dbReturning(row: Record<string, unknown> | null): VehicleDatabase {
  return {
    runSync: () => ({ lastInsertRowId: 0 }),
    getAllSync: () => [],
    getFirstSync: () => row as never,
  };
}

function vehicleDbRow(archivedAt: string | null = null) {
  return {
    id: 7,
    vehicle_type: 'car',
    make: 'SEAT',
    model: 'Ibiza 6K',
    year: 1996,
    engine: '1.4',
    fuel_type: 'petrol',
    odometer_km: 275370,
    preferred_distance_unit: 'km',
    photo_uri: null,
    notes: null,
    created_at: '2026-01-01T00:00:00.000Z',
    updated_at: '2026-01-01T00:00:00.000Z',
    archived_at: archivedAt,
  };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('active vehicle preference', () => {
  it('saves and loads the active vehicle id', async () => {
    await saveActiveVehicleId(7);
    await expect(loadActiveVehicleId()).resolves.toBe(7);
    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('7');
  });

  it('returns null when nothing is stored', async () => {
    await expect(loadActiveVehicleId()).resolves.toBeNull();
  });

  it.each(['abc', '-2', '0', '3.5'])('rejects stored value "%s" and clears it', async (value) => {
    await AsyncStorage.setItem(KEY, value);
    await expect(loadActiveVehicleId()).resolves.toBeNull();
    await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
  });

  it('clears the preference', async () => {
    await saveActiveVehicleId(7);
    await clearActiveVehicleId();
    await expect(loadActiveVehicleId()).resolves.toBeNull();
  });
});

describe('saveActiveVehicleId failures', () => {
  it('rejects when AsyncStorage fails so the caller can surface an error', async () => {
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk full'));

    await expect(saveActiveVehicleId(7)).rejects.toThrow('disk full');
  });

  it('leaves no persisted selection after a failed save', async () => {
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk full'));

    await expect(saveActiveVehicleId(7)).rejects.toThrow();

    // The vehicle is not presented as active: nothing was stored.
    await expect(resolveActiveVehicleId(dbReturning(vehicleDbRow()))).resolves.toBeNull();
  });

  it('a retry persists correctly after a failed save', async () => {
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk full'));

    await expect(saveActiveVehicleId(7)).rejects.toThrow();
    await saveActiveVehicleId(7);

    await expect(resolveActiveVehicleId(dbReturning(vehicleDbRow()))).resolves.toBe(7);
  });

  it('a failed preference write does not touch vehicle domain data', async () => {
    const readDb = jest.fn(() => vehicleDbRow() as never);
    const db: VehicleDatabase = {
      runSync: () => ({ lastInsertRowId: 0 }),
      getAllSync: () => [],
      getFirstSync: readDb,
    };
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk full'));

    await expect(saveActiveVehicleId(7)).rejects.toThrow();

    // The failed write stored nothing, so resolution never reaches the
    // database layer and domain data is untouched.
    await expect(resolveActiveVehicleId(db)).resolves.toBeNull();
    expect(readDb).not.toHaveBeenCalled();
  });
});

describe('loadActiveVehicleId read failures', () => {
  it('propagates a storage read failure instead of reporting empty', async () => {
    await AsyncStorage.setItem(KEY, '7');
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('storage unavailable'));

    await expect(loadActiveVehicleId()).rejects.toThrow('storage unavailable');

    // The stored preference is still intact underneath the failure.
    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('7');
  });
});

describe('ensureActiveVehicleId — first-vehicle auto-selection', () => {
  it('auto-selects the new vehicle when no preference exists', async () => {
    await ensureActiveVehicleId(dbReturning(null), 8);

    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('8');
  });

  it('does not overwrite an existing active preference', async () => {
    await AsyncStorage.setItem(KEY, '7');

    await ensureActiveVehicleId(dbReturning(vehicleDbRow()), 8);

    expect(AsyncStorage.setItem).not.toHaveBeenCalledWith(KEY, '8');
    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('7');
  });

  it('keeps the stored preference and skips auto-selection when the read fails', async () => {
    // Regression: a transient read failure was treated as "no preference",
    // overwriting the stored active id (7) with the new vehicle (8).
    await AsyncStorage.setItem(KEY, '7');
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('storage unavailable'));

    await expect(ensureActiveVehicleId(dbReturning(vehicleDbRow()), 8)).rejects.toThrow(
      'storage unavailable',
    );

    expect(AsyncStorage.setItem).not.toHaveBeenCalledWith(KEY, '8');
    await expect(AsyncStorage.getItem(KEY)).resolves.toBe('7');
  });
});

describe('resolveActiveVehicleId', () => {
  it('returns the id when the vehicle exists and is not archived', async () => {
    await saveActiveVehicleId(7);
    await expect(resolveActiveVehicleId(dbReturning(vehicleDbRow()))).resolves.toBe(7);
  });

  it('clears and rejects an archived active vehicle', async () => {
    await saveActiveVehicleId(7);
    const db = dbReturning(vehicleDbRow('2026-02-02T00:00:00.000Z'));

    await expect(resolveActiveVehicleId(db)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
  });

  it('clears and rejects a nonexistent active vehicle', async () => {
    await saveActiveVehicleId(42);
    await expect(resolveActiveVehicleId(dbReturning(null))).resolves.toBeNull();
    await expect(AsyncStorage.getItem(KEY)).resolves.toBeNull();
  });
});
