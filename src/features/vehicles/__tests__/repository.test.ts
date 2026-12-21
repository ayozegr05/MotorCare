import { describe, expect, it } from '@jest/globals';

import {
  archiveVehicle,
  createVehicle,
  getVehicleById,
  listVehicles,
  updateOdometer,
  updateVehicle,
  type VehicleDatabase,
} from '@/features/vehicles/repository';
import type { NewVehicle } from '@/features/vehicles/types';

const vehicleRow = {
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
  notes: 'Daily driver',
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  archived_at: null,
} as const;

const newVehicle: NewVehicle = {
  vehicleType: 'car',
  make: 'SEAT',
  model: 'Ibiza 6K',
  year: 1996,
  engine: '1.4',
  fuelType: 'petrol',
  odometerKm: 275370,
  preferredDistanceUnit: 'km',
  photoUri: null,
  notes: 'Daily driver',
};

interface RecordedCall {
  sql: string;
  params?: unknown[];
}

function createFakeDb(rows: Record<string, unknown>[] = [vehicleRow]) {
  const calls: RecordedCall[] = [];
  const db: VehicleDatabase = {
    runSync(sql, params) {
      calls.push({ sql, params });
      return { lastInsertRowId: 7 };
    },
    getAllSync(sql, params) {
      calls.push({ sql, params });
      return rows as never;
    },
    getFirstSync(sql, params) {
      calls.push({ sql, params });
      return (rows[0] ?? null) as never;
    },
  };
  return { db, calls };
}

describe('listVehicles', () => {
  it('excludes archived vehicles by default', () => {
    const { db, calls } = createFakeDb();
    const vehicles = listVehicles(db);

    expect(calls[0].sql).toContain('archived_at IS NULL');
    expect(vehicles).toHaveLength(1);
    expect(vehicles[0].make).toBe('SEAT');
    expect(vehicles[0].odometerKm).toBe(275370);
    expect(vehicles[0].archivedAt).toBeNull();
  });
});

describe('getVehicleById', () => {
  it('returns the mapped vehicle when found', () => {
    const { db, calls } = createFakeDb();
    const vehicle = getVehicleById(db, 7);

    expect(calls[0].params).toEqual([7]);
    expect(vehicle?.id).toBe(7);
    expect(vehicle?.vehicleType).toBe('car');
    expect(vehicle?.preferredDistanceUnit).toBe('km');
  });

  it('returns null for a missing vehicle', () => {
    const { db } = createFakeDb([]);
    expect(getVehicleById(db, 99)).toBeNull();
  });
});

describe('createVehicle', () => {
  it('inserts with bound parameters and returns the created vehicle', () => {
    const { db, calls } = createFakeDb();
    const created = createVehicle(db, newVehicle, '2026-01-01T00:00:00.000Z');

    const insert = calls[0];
    expect(insert.sql).toContain('INSERT INTO vehicles');
    expect(insert.params).toEqual([
      'car',
      'SEAT',
      'Ibiza 6K',
      1996,
      '1.4',
      'petrol',
      275370,
      'km',
      null,
      'Daily driver',
      '2026-01-01T00:00:00.000Z',
      '2026-01-01T00:00:00.000Z',
    ]);
    expect(created.id).toBe(7);
  });
});

describe('updateVehicle', () => {
  it('updates mutable fields and refreshes updated_at without touching archived_at', () => {
    const { db, calls } = createFakeDb();
    updateVehicle(db, 7, newVehicle, '2026-02-02T00:00:00.000Z');

    const update = calls[0];
    expect(update.sql).toContain('UPDATE vehicles');
    expect(update.sql).toContain('updated_at');
    expect(update.sql).not.toContain('archived_at =');
    expect(update.params?.at(-1)).toBe(7);
  });
});

describe('updateOdometer', () => {
  it('stores the canonical kilometre value', () => {
    const { db, calls } = createFakeDb();
    updateOdometer(db, 7, 300000, '2026-02-02T00:00:00.000Z');

    expect(calls[0].sql).toContain('odometer_km = ?');
    expect(calls[0].params).toEqual([300000, '2026-02-02T00:00:00.000Z', 7]);
  });
});

describe('archiveVehicle', () => {
  it('sets archived_at instead of deleting the row', () => {
    const { db, calls } = createFakeDb();
    archiveVehicle(db, 7, '2026-02-02T00:00:00.000Z');

    expect(calls[0].sql).toContain('UPDATE vehicles');
    expect(calls[0].sql).toContain('archived_at = ?');
    expect(calls[0].sql).toContain('archived_at IS NULL');
    expect(calls[0].sql).not.toContain('DELETE');
    expect(calls[0].params).toEqual(['2026-02-02T00:00:00.000Z', '2026-02-02T00:00:00.000Z', 7]);
  });
});

describe('persistence failures', () => {
  // A db whose writes always fail — repository errors must propagate so the
  // screens can surface a translated, retryable message.
  function failingDb(): { db: VehicleDatabase } {
    const db: VehicleDatabase = {
      runSync() {
        throw new Error('sqlite locked');
      },
      getAllSync: () => [],
      getFirstSync: () => null,
    };
    return { db };
  }

  it('createVehicle propagates the write failure', () => {
    const { db } = failingDb();
    expect(() => createVehicle(db, newVehicle)).toThrow('sqlite locked');
  });

  it('updateVehicle propagates the write failure', () => {
    const { db } = failingDb();
    expect(() => updateVehicle(db, 7, newVehicle)).toThrow('sqlite locked');
  });

  it('updateOdometer propagates the write failure', () => {
    const { db } = failingDb();
    expect(() => updateOdometer(db, 7, 300000)).toThrow('sqlite locked');
  });

  it('archiveVehicle propagates the write failure', () => {
    const { db } = failingDb();
    expect(() => archiveVehicle(db, 7)).toThrow('sqlite locked');
  });
});
