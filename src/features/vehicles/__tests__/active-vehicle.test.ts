import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';

import {
  ensureActiveVehicleId,
  loadActiveVehicleIds,
  loadLastConsultedVehicleId,
  resolveActiveVehicleIds,
  resolveLastConsultedVehicleId,
  saveActiveVehicleIds,
  saveLastConsultedVehicleId,
  setVehicleActive,
} from '@/features/vehicles/active-vehicle';
import type { VehicleDatabase } from '@/features/vehicles/repository';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- official jest mock entry point
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

const IDS_KEY = '@motorcare/active-vehicle-ids';
const LAST_KEY = '@motorcare/last-vehicle-id';
const LEGACY_KEY = '@motorcare/active-vehicle-id';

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

describe('active vehicle ids preference', () => {
  it('saves and loads a set of active vehicle ids', async () => {
    await saveActiveVehicleIds([7, 9]);
    await expect(loadActiveVehicleIds()).resolves.toEqual([7, 9]);
    await expect(AsyncStorage.getItem(IDS_KEY)).resolves.toBe('[7,9]');
  });

  it('returns an empty set when nothing is stored', async () => {
    await expect(loadActiveVehicleIds()).resolves.toEqual([]);
  });

  it('supports several vehicles active at once', async () => {
    await setVehicleActive(7, true);
    await setVehicleActive(9, true);
    await expect(loadActiveVehicleIds()).resolves.toEqual([7, 9]);
  });

  it('removes only the toggled vehicle, keeping the rest active', async () => {
    await saveActiveVehicleIds([7, 9]);
    await setVehicleActive(9, false);
    await expect(loadActiveVehicleIds()).resolves.toEqual([7]);
  });

  it('dedupes repeated activations and malformed stored entries', async () => {
    await setVehicleActive(7, true);
    await setVehicleActive(7, true);
    await expect(loadActiveVehicleIds()).resolves.toEqual([7]);

    await AsyncStorage.setItem(IDS_KEY, '[7, "x", -1, 7, 9]');
    await expect(loadActiveVehicleIds()).resolves.toEqual([7, 9]);
  });

  it('self-heals corrupted JSON instead of failing the garage', async () => {
    await AsyncStorage.setItem(IDS_KEY, '{oops');
    await expect(loadActiveVehicleIds()).resolves.toEqual([]);
    await expect(AsyncStorage.getItem(IDS_KEY)).resolves.toBeNull();
  });

  it('migrates the legacy single-id preference into the set once', async () => {
    await AsyncStorage.setItem(LEGACY_KEY, '7');
    await expect(loadActiveVehicleIds()).resolves.toEqual([7]);
    await expect(AsyncStorage.getItem(LEGACY_KEY)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(IDS_KEY)).resolves.toBe('[7]');
    // The stored set wins afterwards — a removed active stays removed.
    await setVehicleActive(7, false);
    await expect(loadActiveVehicleIds()).resolves.toEqual([]);
  });
});

describe('resolveActiveVehicleIds', () => {
  it('keeps ids pointing to live vehicles', async () => {
    await saveActiveVehicleIds([7]);
    const db = dbReturning(vehicleDbRow());
    await expect(resolveActiveVehicleIds(db)).resolves.toEqual([7]);
  });

  it('drops ids whose vehicle was archived or deleted, rewriting the set', async () => {
    await saveActiveVehicleIds([7]);
    const db = dbReturning(vehicleDbRow('2026-02-01T00:00:00.000Z'));
    await expect(resolveActiveVehicleIds(db)).resolves.toEqual([]);
    await expect(AsyncStorage.getItem(IDS_KEY)).resolves.toBe('[]');

    await saveActiveVehicleIds([7]);
    const missing = dbReturning(null);
    await expect(resolveActiveVehicleIds(missing)).resolves.toEqual([]);
    await expect(AsyncStorage.getItem(IDS_KEY)).resolves.toBe('[]');
  });

  it('propagates storage read failures instead of reporting an empty set', async () => {
    jest.mocked(AsyncStorage.getItem).mockRejectedValueOnce(new Error('io'));
    await expect(resolveActiveVehicleIds(dbReturning(vehicleDbRow()))).rejects.toThrow('io');
  });
});

describe('ensureActiveVehicleId', () => {
  it('activates the first vehicle when no active exists', async () => {
    const db = dbReturning(vehicleDbRow());
    await ensureActiveVehicleId(db, 7);
    await expect(loadActiveVehicleIds()).resolves.toEqual([7]);
  });

  it('does not touch an existing active set', async () => {
    await saveActiveVehicleIds([9]);
    const db = dbReturning(vehicleDbRow());
    await ensureActiveVehicleId(db, 7);
    await expect(loadActiveVehicleIds()).resolves.toEqual([9]);
  });
});

describe('last consulted vehicle', () => {
  it('saves and loads the last consulted id', async () => {
    await saveLastConsultedVehicleId(9);
    await expect(loadLastConsultedVehicleId()).resolves.toBe(9);
    await expect(AsyncStorage.getItem(LAST_KEY)).resolves.toBe('9');
  });

  it('returns null and cleans up an invalid stored value', async () => {
    await AsyncStorage.setItem(LAST_KEY, 'abc');
    await expect(loadLastConsultedVehicleId()).resolves.toBeNull();
    await expect(AsyncStorage.getItem(LAST_KEY)).resolves.toBeNull();
  });

  it('resolves to the vehicle while clearing dangling archived ids', async () => {
    await saveLastConsultedVehicleId(7);
    await expect(resolveLastConsultedVehicleId(dbReturning(vehicleDbRow()))).resolves.toBe(7);

    const archived = dbReturning(vehicleDbRow('2026-02-01T00:00:00.000Z'));
    await expect(resolveLastConsultedVehicleId(archived)).resolves.toBeNull();
    await expect(AsyncStorage.getItem(LAST_KEY)).resolves.toBeNull();
  });
});

describe('preference write failures', () => {
  it('rejects when AsyncStorage fails so the caller can surface an error', async () => {
    jest.mocked(AsyncStorage.setItem).mockRejectedValueOnce(new Error('disk full'));
    await expect(setVehicleActive(7, true)).rejects.toThrow('disk full');
  });
});
