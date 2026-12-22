import { describe, expect, it } from '@jest/globals';

import {
  createMaintenanceRecord,
  deleteMaintenanceRecord,
  getMaintenanceRecordById,
  listMaintenanceRecordsForVehicle,
  updateMaintenanceRecord,
  type MaintenanceDatabase,
} from '@/features/maintenance/repository';
import type { NewMaintenanceRecord } from '@/features/maintenance/types';

const recordRow = {
  id: 3,
  vehicle_id: 7,
  category: 'oil',
  performed_at: '2026-01-15T00:00:00.000Z',
  odometer_km: 45000,
  cost: 89.9,
  provider: 'Taller Norte',
  notes: 'Oil + filter',
  created_at: '2026-01-15T10:00:00.000Z',
  updated_at: '2026-01-15T10:00:00.000Z',
} as const;

const newRecord: NewMaintenanceRecord = {
  vehicleId: 7,
  category: 'oil',
  performedAt: '2026-01-15T00:00:00.000Z',
  odometerKm: 45000,
  cost: 89.9,
  provider: 'Taller Norte',
  notes: 'Oil + filter',
};

interface RecordedCall {
  sql: string;
  params?: unknown[];
}

function createFakeDb(rows: Record<string, unknown>[] = [recordRow]) {
  const calls: RecordedCall[] = [];
  const db: MaintenanceDatabase = {
    runSync(sql, params) {
      calls.push({ sql, params });
      return { lastInsertRowId: 3 };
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

describe('listMaintenanceRecordsForVehicle', () => {
  it('filters by vehicle_id so vehicles stay isolated', () => {
    const { db, calls } = createFakeDb();
    const records = listMaintenanceRecordsForVehicle(db, 7);

    expect(calls[0].sql).toContain('WHERE vehicle_id = ?');
    expect(calls[0].params).toEqual([7]);
    expect(records).toHaveLength(1);
    expect(records[0].vehicleId).toBe(7);
    expect(records[0].category).toBe('oil');
  });

  it('orders chronologically, most recent first', () => {
    const { db, calls } = createFakeDb();
    listMaintenanceRecordsForVehicle(db, 7);

    expect(calls[0].sql).toContain('ORDER BY performed_at DESC');
  });
});

describe('getMaintenanceRecordById', () => {
  it('returns the mapped record when found', () => {
    const { db, calls } = createFakeDb();
    const record = getMaintenanceRecordById(db, 3);

    expect(calls[0].params).toEqual([3]);
    expect(record?.id).toBe(3);
    expect(record?.performedAt).toBe('2026-01-15T00:00:00.000Z');
    expect(record?.odometerKm).toBe(45000);
    expect(record?.cost).toBe(89.9);
  });

  it('returns null for a missing record', () => {
    const { db } = createFakeDb([]);
    expect(getMaintenanceRecordById(db, 99)).toBeNull();
  });
});

describe('createMaintenanceRecord', () => {
  it('inserts with bound parameters and returns the created record', () => {
    const { db, calls } = createFakeDb();
    const created = createMaintenanceRecord(db, newRecord, '2026-01-15T10:00:00.000Z');

    const insert = calls[0];
    expect(insert.sql).toContain('INSERT INTO maintenance_records');
    expect(insert.sql).not.toContain('2026-01-15T00:00:00.000Z');
    expect(insert.params).toEqual([
      7,
      'oil',
      '2026-01-15T00:00:00.000Z',
      45000,
      89.9,
      'Taller Norte',
      'Oil + filter',
      '2026-01-15T10:00:00.000Z',
      '2026-01-15T10:00:00.000Z',
    ]);
    expect(created.id).toBe(3);
  });

  it('persists nullable odometer, cost, provider and notes', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      odometerKm: null,
      cost: null,
      provider: null,
      notes: null,
    });

    expect(calls[0].params?.slice(3, 7)).toEqual([null, null, null, null]);
  });
});

describe('updateMaintenanceRecord', () => {
  it('updates mutable fields and refreshes updated_at without touching vehicle_id', () => {
    const { db, calls } = createFakeDb();
    updateMaintenanceRecord(
      db,
      3,
      {
        category: 'brakes',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: 46000,
        cost: 120,
        provider: 'Taller Norte',
        notes: 'Front pads',
      },
      '2026-02-02T00:00:00.000Z',
    );

    const update = calls[0];
    expect(update.sql).toContain('UPDATE maintenance_records');
    expect(update.sql).toContain('updated_at');
    expect(update.sql).not.toContain('vehicle_id =');
    expect(update.sql).not.toContain('created_at =');
    expect(update.params?.at(-1)).toBe(3);
  });
});

describe('deleteMaintenanceRecord', () => {
  it('removes the row by id', () => {
    const { db, calls } = createFakeDb();
    deleteMaintenanceRecord(db, 3);

    expect(calls[0].sql).toContain('DELETE FROM maintenance_records');
    expect(calls[0].params).toEqual([3]);
  });
});

describe('persistence failures', () => {
  // A db whose writes always fail — repository errors must propagate so the
  // screens can surface a translated, retryable message.
  function failingDb(): { db: MaintenanceDatabase } {
    const db: MaintenanceDatabase = {
      runSync() {
        throw new Error('sqlite locked');
      },
      getAllSync: () => [],
      getFirstSync: () => null,
    };
    return { db };
  }

  it('createMaintenanceRecord propagates the write failure', () => {
    const { db } = failingDb();
    expect(() => createMaintenanceRecord(db, newRecord)).toThrow('sqlite locked');
  });

  it('updateMaintenanceRecord propagates the write failure', () => {
    const { db } = failingDb();
    expect(() =>
      updateMaintenanceRecord(db, 3, {
        category: 'oil',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: null,
        cost: null,
        provider: null,
        notes: null,
      }),
    ).toThrow('sqlite locked');
  });

  it('deleteMaintenanceRecord propagates the write failure', () => {
    const { db } = failingDb();
    expect(() => deleteMaintenanceRecord(db, 3)).toThrow('sqlite locked');
  });
});
