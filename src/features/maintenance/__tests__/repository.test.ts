import { describe, expect, it } from '@jest/globals';

import {
  createMaintenanceRecord,
  deleteMaintenanceRecord,
  getMaintenanceRecordById,
  listMaintenanceRecordsForVehicle,
  listUsedPartComponents,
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
  at_workshop: null,
  service_location: 'unknown',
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

function createFakeDb(
  rows: Record<string, unknown>[] = [recordRow],
  partRows: Record<string, unknown>[] = [],
) {
  const calls: RecordedCall[] = [];
  const db: MaintenanceDatabase = {
    runSync(sql, params) {
      calls.push({ sql, params });
      return { lastInsertRowId: 3 };
    },
    getAllSync(sql, params) {
      calls.push({ sql, params });
      /* Part details ride a separate query — the 1:N rows can't join the
       * main SELECT. Queries binding record_ids filter on them; aggregate
       * queries (listUsedPartComponents) get every row back. */
      if (sql.includes('maintenance_part_details')) {
        if (sql.includes('record_id IN')) {
          const ids = new Set((params ?? []) as number[]);
          return partRows.filter((r) => ids.has(r.record_id as number)) as never;
        }
        return partRows as never;
      }
      return rows as never;
    },
    getFirstSync(sql, params) {
      calls.push({ sql, params });
      return (rows[0] ?? null) as never;
    },
    withTransactionSync(task) {
      task();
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
      null,
      'unknown',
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
    expect(calls[0].params?.[8]).toBeNull();
  });
});

describe('at_workshop flag', () => {
  it('persists 1 for workshop-done parts and 0 for DIY', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', atWorkshop: true });
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', atWorkshop: false });

    const inserts = calls.filter((c) => c.sql.includes('INSERT INTO maintenance_records'));
    expect(inserts[0].params?.[6]).toBe(1);
    expect(inserts[1].params?.[6]).toBe(0);
  });

  it('persists NULL for a parts record without a workshop choice', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', atWorkshop: null });

    expect(calls[0].params?.[6]).toBeNull();
  });

  it('keeps NULL when updating other fields without a workshop choice', () => {
    const { db, calls } = createFakeDb();
    updateMaintenanceRecord(db, 3, {
      category: 'parts',
      performedAt: '2026-02-01T00:00:00.000Z',
      odometerKm: 46000,
      cost: 120,
      provider: 'Taller Norte',
      atWorkshop: null,
      notes: null,
    });

    const update = calls.find((c) => c.sql.includes('UPDATE maintenance_records'));
    expect(update?.params?.[5]).toBeNull();
  });

  it('nulls the flag for non-parts categories', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'oil', atWorkshop: true });

    expect(calls[0].params?.[6]).toBeNull();
  });

  it.each([
    [1, true],
    [0, false],
    [null, null],
  ])('maps a stored %s back to atWorkshop %s', (stored, expected) => {
    const { db } = createFakeDb([{ ...recordRow, category: 'parts', at_workshop: stored }]);

    expect(getMaintenanceRecordById(db, 3)?.atWorkshop).toBe(expected);
  });
});

describe('service_location', () => {
  it('translates parts + atWorkshop true/false into workshop/own', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', atWorkshop: true });
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', atWorkshop: false });

    const inserts = calls.filter((c) => c.sql.includes('INSERT INTO maintenance_records'));
    expect(inserts[0].params?.[7]).toBe('workshop');
    expect(inserts[0].params?.[6]).toBe(1);
    expect(inserts[1].params?.[7]).toBe('own');
    expect(inserts[1].params?.[6]).toBe(0);
  });

  it('defaults parts + atWorkshop null to unknown', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', atWorkshop: null });

    expect(calls[0].params?.[7]).toBe('unknown');
  });

  it('stores an explicit serviceLocation for any category', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'oil', serviceLocation: 'workshop' });
    createMaintenanceRecord(db, { ...newRecord, category: 'brakes', serviceLocation: 'own' });

    const inserts = calls.filter((c) => c.sql.includes('INSERT INTO maintenance_records'));
    expect(inserts[0].params?.[7]).toBe('workshop');
    expect(inserts[0].params?.[6]).toBeNull(); // at_workshop stays meaningless
    expect(inserts[1].params?.[7]).toBe('own');
  });

  it('defaults to unknown when nothing is stated', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'oil' });

    expect(calls[0].params?.[7]).toBe('unknown');
  });

  it('translates serviceLocation back into at_workshop for parts callers', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', serviceLocation: 'workshop' });
    createMaintenanceRecord(db, { ...newRecord, category: 'parts', serviceLocation: 'own' });

    const inserts = calls.filter((c) => c.sql.includes('INSERT INTO maintenance_records'));
    expect(inserts[0].params?.[6]).toBe(1);
    expect(inserts[0].params?.[7]).toBe('workshop');
    expect(inserts[1].params?.[6]).toBe(0);
    expect(inserts[1].params?.[7]).toBe('own');
  });

  it('writes service_location on update too', () => {
    const { db, calls } = createFakeDb();
    updateMaintenanceRecord(db, 3, {
      category: 'brakes',
      performedAt: '2026-02-01T00:00:00.000Z',
      odometerKm: 46000,
      cost: 120,
      provider: 'Taller Norte',
      serviceLocation: 'workshop',
      notes: 'Front pads',
    });

    const update = calls.find((c) => c.sql.includes('UPDATE maintenance_records'));
    expect(update?.params?.[6]).toBe('workshop');
  });

  it.each([
    ['workshop', 'workshop'],
    ['own', 'own'],
    ['unknown', 'unknown'],
    [null, 'unknown'],
  ])('maps a stored %s back to serviceLocation %s', (stored, expected) => {
    const { db } = createFakeDb([{ ...recordRow, service_location: stored }]);

    expect(getMaintenanceRecordById(db, 3)?.serviceLocation).toBe(expected);
  });
});

describe('part details', () => {
  it('writes one row per component sharing the work, inside the transaction', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      category: 'parts',
      serviceLocation: 'workshop',
      parts: { components: ['battery'], works: ['change'] },
    });

    const insert = calls.find((c) => c.sql.includes('INSERT INTO maintenance_part_details'));
    expect(insert?.params).toEqual([3, 'battery', 'change']);
    // The main record carries the translated location, not a duplicate row.
    const recordInsert = calls.find((c) => c.sql.includes('INSERT INTO maintenance_records'));
    expect(recordInsert?.params?.[7]).toBe('workshop');
    expect(recordInsert?.params?.[6]).toBe(1); // at_workshop stays in sync
  });

  it('writes a row per selected component — multi-part records share one work', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      category: 'parts',
      parts: { components: ['sparkPlugs', 'cables', 'Bobina extra'], works: ['change'] },
    });

    const inserts = calls.filter((c) => c.sql.includes('INSERT INTO maintenance_part_details'));
    expect(inserts.map((c) => c.params)).toEqual([
      [3, 'sparkPlugs', 'change'],
      [3, 'cables', 'change'],
      [3, 'Bobina extra', 'change'],
    ]);
  });

  it('stores several works as a comma-separated list shared by the components', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      category: 'parts',
      parts: { components: ['battery', 'cables'], works: ['change', 'inspection'] },
    });

    const inserts = calls.filter((c) => c.sql.includes('INSERT INTO maintenance_part_details'));
    expect(inserts.map((c) => c.params)).toEqual([
      [3, 'battery', 'change,inspection'],
      [3, 'cables', 'change,inspection'],
    ]);
  });

  it('reads a comma-separated work list back as an ordered works array', () => {
    const { db } = createFakeDb(
      [{ ...recordRow, category: 'parts' }],
      [{ record_id: 3, component: 'battery', work: 'repair,change' }],
    );

    expect(getMaintenanceRecordById(db, 3)?.parts).toEqual({
      components: ['battery'],
      works: ['repair', 'change'],
    });
  });

  it('clears part details for non-parts categories and never writes one', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      parts: { components: ['battery'], works: ['change'] },
    });

    expect(calls.some((c) => c.sql.includes('DELETE FROM maintenance_part_details'))).toBe(true);
    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_part_details'))).toBe(false);
  });

  it('writes nothing when no component is picked — work alone has no row', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      category: 'parts',
      parts: { components: [], works: ['change'] },
    });

    expect(calls.some((c) => c.sql.includes('DELETE FROM maintenance_part_details'))).toBe(true);
    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_part_details'))).toBe(false);
  });

  it('stores NULL work when the key is not part of the catalog', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, {
      ...newRecord,
      category: 'parts',
      parts: { components: ['alternator'], works: ['bogus' as never] },
    });

    const insert = calls.find((c) => c.sql.includes('INSERT INTO maintenance_part_details'));
    expect(insert?.params).toEqual([3, 'alternator', null]);
  });

  it('maps stored detail rows back to parts, components in order', () => {
    const { db } = createFakeDb(
      [{ ...recordRow, category: 'parts' }],
      [
        { record_id: 3, component: 'sparkPlugs', work: 'change' },
        { record_id: 3, component: 'cables', work: 'change' },
      ],
    );

    expect(getMaintenanceRecordById(db, 3)?.parts).toEqual({
      components: ['sparkPlugs', 'cables'],
      works: ['change'],
    });
  });

  it('keeps parts null for a legacy parts record with no detail row', () => {
    const { db } = createFakeDb([{ ...recordRow, category: 'parts' }]);

    expect(getMaintenanceRecordById(db, 3)?.parts).toBeNull();
  });
});

describe('listUsedPartComponents', () => {
  it('queries saved components most-used first', () => {
    const { db, calls } = createFakeDb(
      [],
      [
        { record_id: 1, component: 'battery' },
        { record_id: 2, component: 'alternador' },
      ],
    );

    expect(listUsedPartComponents(db)).toEqual(['battery', 'alternador']);
    expect(calls[0].sql).toContain('maintenance_part_details');
    expect(calls[0].sql).toContain('ORDER BY COUNT(*) DESC');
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

describe('oil details', () => {
  const oil = { oilType: '5W-30', oilFilter: 'Bosch P7157', oilFilterIncluded: true, liters: 4.5 };

  it('inserts the detail row with bound parameters on create', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, oil });

    const detailInsert = calls.find((c) => c.sql.includes('INSERT INTO maintenance_oil_details'));
    expect(detailInsert).toBeDefined();
    expect(detailInsert?.params).toEqual([3, '5W-30', 'Bosch P7157', 1, 4.5]);
  });

  it('does not insert a detail row when the record has no oil data', () => {
    const { db, calls } = createFakeDb();
    createMaintenanceRecord(db, { ...newRecord, category: 'brakes', oil: null });

    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_oil_details'))).toBe(false);
  });

  it('replaces detail data on update', () => {
    const { db, calls } = createFakeDb();
    updateMaintenanceRecord(
      db,
      3,
      {
        category: 'oil',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: 46000,
        cost: 120,
        provider: null,
        notes: null,
        oil: { oilType: '0W-20', oilFilter: null, oilFilterIncluded: false, liters: 5 },
      },
      '2026-02-02T00:00:00.000Z',
    );

    const detailDelete = calls.find((c) => c.sql.includes('DELETE FROM maintenance_oil_details'));
    expect(detailDelete?.params).toEqual([3]);
    const detailInsert = calls.find((c) => c.sql.includes('INSERT INTO maintenance_oil_details'));
    expect(detailInsert?.params).toEqual([3, '0W-20', null, 0, 5]);
  });

  it('clears stored details when the update carries none', () => {
    const { db, calls } = createFakeDb();
    updateMaintenanceRecord(db, 3, {
      category: 'brakes',
      performedAt: '2026-02-01T00:00:00.000Z',
      odometerKm: null,
      cost: null,
      provider: null,
      notes: null,
      oil: null,
    });

    expect(calls.some((c) => c.sql.includes('DELETE FROM maintenance_oil_details'))).toBe(true);
    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_oil_details'))).toBe(false);
  });

  it('ignores oil data on create when the category is not oil', () => {
    const { db, calls } = createFakeDb([{ ...recordRow, category: 'brakes' }]);
    const created = createMaintenanceRecord(db, { ...newRecord, category: 'brakes', oil });

    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_oil_details'))).toBe(false);
    // The stale-detail cleanup still runs, and normal record data persists.
    expect(calls.some((c) => c.sql.includes('DELETE FROM maintenance_oil_details'))).toBe(true);
    expect(calls[0].params?.slice(1, 3)).toEqual(['brakes', '2026-01-15T00:00:00.000Z']);
    expect(created.oil).toBeNull();
    expect(created.category).toBe('brakes');
    expect(created.cost).toBe(89.9);
  });

  it('ignores oil data on update when the category is not oil', () => {
    const { db, calls } = createFakeDb([{ ...recordRow, category: 'brakes' }]);
    const updated = updateMaintenanceRecord(db, 3, {
      category: 'brakes',
      performedAt: '2026-02-01T00:00:00.000Z',
      odometerKm: 46000,
      cost: 120,
      provider: null,
      notes: 'Front pads',
      oil,
    });

    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_oil_details'))).toBe(false);
    // Normal record data is written through untouched.
    const update = calls.find((c) => c.sql.includes('UPDATE maintenance_records'));
    expect(update?.params).toEqual([
      'brakes',
      '2026-02-01T00:00:00.000Z',
      46000,
      120,
      null,
      null,
      'unknown',
      'Front pads',
      expect.any(String),
      3,
    ]);
    expect(updated?.oil).toBeNull();
    expect(updated?.category).toBe('brakes');
  });

  it('drops the stored detail when a record changes from oil to another category', () => {
    const { db, calls } = createFakeDb();
    updateMaintenanceRecord(db, 3, {
      category: 'tires',
      performedAt: '2026-02-01T00:00:00.000Z',
      odometerKm: null,
      cost: null,
      provider: null,
      notes: null,
      oil,
    });

    const detailDelete = calls.find((c) => c.sql.includes('DELETE FROM maintenance_oil_details'));
    expect(detailDelete?.params).toEqual([3]);
    expect(calls.some((c) => c.sql.includes('INSERT INTO maintenance_oil_details'))).toBe(false);
  });

  it('maps joined oil columns into record.oil', () => {
    const joinedRow = {
      ...recordRow,
      oil_type: '5W-30',
      oil_filter: 'Bosch P7157',
      oil_filter_included: 1,
      liters: 4.5,
    };
    const { db } = createFakeDb([joinedRow]);

    const record = getMaintenanceRecordById(db, 3);

    expect(record?.oil).toEqual(oil);
  });

  it('maps a record without a detail row to oil: null', () => {
    const { db } = createFakeDb();

    const record = getMaintenanceRecordById(db, 3);

    expect(record?.oil).toBeNull();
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
      withTransactionSync(task) {
        task();
      },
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

describe('atomic writes', () => {
  // Stateful fake: interprets the repository's SQL into in-memory Maps and
  // rolls both back when a transaction throws, so tests assert final state.
  type DetailRow = {
    record_id: number;
    oil_type: string | null;
    oil_filter: string | null;
    oil_filter_included?: number | null;
    liters: number | null;
  };
  type VehicleRow = { id: number; odometer_km: number };

  function statefulDb(
    seed: {
      records?: Record<string, unknown>[];
      details?: DetailRow[];
      brakeDetails?: { record_id: number; work: string | null; axle: string | null }[];
      tireDetails?: {
        record_id: number;
        work: string | null;
        positions: string | null;
        brand: string | null;
        size: string | null;
      }[];
      partDetails?: {
        record_id: number;
        component: string;
        work: string | null;
      }[];
      vehicles?: VehicleRow[];
    } = {},
    failOn?: 'detailInsert' | 'detailDelete' | 'vehicleUpdate',
  ) {
    const records = new Map((seed.records ?? []).map((r) => [r.id as number, { ...r }]));
    const details = new Map((seed.details ?? []).map((d) => [d.record_id, { ...d }]));
    const brakeDetails = new Map(
      (seed.brakeDetails ?? []).map((d) => [d.record_id as number, { ...d }]),
    );
    const tireDetails = new Map(
      (seed.tireDetails ?? []).map((d) => [d.record_id as number, { ...d }]),
    );
    /* One map entry per record holding its component rows — the real
     * table is 1:N since a parts record covers several components. */
    const partDetails = new Map<
      number,
      { record_id: number; component: string; work: string | null }[]
    >();
    for (const d of seed.partDetails ?? []) {
      const rows = partDetails.get(d.record_id) ?? [];
      rows.push({ ...d });
      partDetails.set(d.record_id, rows);
    }
    const vehicles = new Map((seed.vehicles ?? []).map((v) => [v.id, { ...v }]));
    let nextId = Math.max(0, ...records.keys()) + 1;

    const db: MaintenanceDatabase = {
      withTransactionSync(task) {
        const recordsSnapshot = new Map(records);
        const detailsSnapshot = new Map(details);
        const brakeDetailsSnapshot = new Map(brakeDetails);
        const tireDetailsSnapshot = new Map(tireDetails);
        const partDetailsSnapshot = new Map(
          [...partDetails.entries()].map(([k, v]) => [k, v.map((r) => ({ ...r }))]),
        );
        const vehiclesSnapshot = new Map(vehicles);
        try {
          task();
        } catch (error) {
          // Restore in place so references held by the test stay valid.
          records.clear();
          recordsSnapshot.forEach((v, k) => records.set(k, v));
          details.clear();
          detailsSnapshot.forEach((v, k) => details.set(k, v));
          brakeDetails.clear();
          brakeDetailsSnapshot.forEach((v, k) => brakeDetails.set(k, v));
          tireDetails.clear();
          tireDetailsSnapshot.forEach((v, k) => tireDetails.set(k, v));
          partDetails.clear();
          partDetailsSnapshot.forEach((v, k) => partDetails.set(k, v));
          vehicles.clear();
          vehiclesSnapshot.forEach((v, k) => vehicles.set(k, v));
          throw error;
        }
      },
      runSync(sql, params) {
        if (sql.includes('INSERT INTO maintenance_records')) {
          const id = nextId++;
          records.set(id, {
            id,
            vehicle_id: params[0],
            category: params[1],
            performed_at: params[2],
            odometer_km: params[3],
            cost: params[4],
            provider: params[5],
            at_workshop: params[6],
            service_location: params[7],
            notes: params[8],
            created_at: params[9],
            updated_at: params[10],
          });
          return { lastInsertRowId: id };
        }
        if (sql.includes('UPDATE maintenance_records')) {
          const id = params.at(-1) as number;
          const row = records.get(id);
          if (row) {
            // Replace, don't mutate: transaction snapshots must keep the
            // previous row object intact to model a real rollback.
            records.set(id, {
              ...row,
              category: params[0],
              performed_at: params[1],
              odometer_km: params[2],
              cost: params[3],
              provider: params[4],
              at_workshop: params[5],
              service_location: params[6],
              notes: params[7],
              updated_at: params[8],
            });
          }
          return { lastInsertRowId: id };
        }
        if (sql.includes('DELETE FROM maintenance_oil_details')) {
          if (failOn === 'detailDelete') {
            throw new Error('detail delete failed');
          }
          details.delete(params[0] as number);
          return { lastInsertRowId: 0 };
        }
        if (sql.includes('INSERT INTO maintenance_oil_details')) {
          if (failOn === 'detailInsert') {
            throw new Error('detail insert failed');
          }
          details.set(params[0] as number, {
            record_id: params[0] as number,
            oil_type: params[1] as string | null,
            oil_filter: params[2] as string | null,
            oil_filter_included: params[3] as number | null,
            liters: params[4] as number | null,
          });
          return { lastInsertRowId: 1 };
        }
        if (sql.includes('DELETE FROM maintenance_brake_details')) {
          brakeDetails.delete(params[0] as number);
          return { lastInsertRowId: 0 };
        }
        if (sql.includes('INSERT INTO maintenance_brake_details')) {
          brakeDetails.set(params[0] as number, {
            record_id: params[0] as number,
            work: params[1] as string | null,
            axle: params[2] as string | null,
          });
          return { lastInsertRowId: 1 };
        }
        if (sql.includes('DELETE FROM maintenance_tire_details')) {
          tireDetails.delete(params[0] as number);
          return { lastInsertRowId: 0 };
        }
        if (sql.includes('INSERT INTO maintenance_tire_details')) {
          tireDetails.set(params[0] as number, {
            record_id: params[0] as number,
            work: params[1] as string | null,
            positions: params[2] as string | null,
            brand: params[3] as string | null,
            size: params[4] as string | null,
          });
          return { lastInsertRowId: 1 };
        }
        if (sql.includes('DELETE FROM maintenance_part_details')) {
          partDetails.delete(params[0] as number);
          return { lastInsertRowId: 0 };
        }
        if (sql.includes('INSERT INTO maintenance_part_details')) {
          const rows = partDetails.get(params[0] as number) ?? [];
          rows.push({
            record_id: params[0] as number,
            component: params[1] as string,
            work: params[2] as string | null,
          });
          partDetails.set(params[0] as number, rows);
          return { lastInsertRowId: 1 };
        }
        if (sql.includes('UPDATE vehicles')) {
          if (failOn === 'vehicleUpdate') {
            throw new Error('vehicle update failed');
          }
          const vehicle = vehicles.get(params[2] as number);
          if (vehicle && vehicle.odometer_km < (params[3] as number)) {
            vehicles.set(vehicle.id, { ...vehicle, odometer_km: params[0] as number });
          }
          return { lastInsertRowId: 0 };
        }
        if (sql.includes('DELETE FROM maintenance_records')) {
          records.delete(params[0] as number);
          return { lastInsertRowId: 0 };
        }
        throw new Error(`unexpected SQL: ${sql}`);
      },
      getAllSync(sql, params) {
        /* The part-details side query: rows whose record_id is bound in
         * the IN list, in insertion order (rowid). */
        if (sql.includes('maintenance_part_details')) {
          const ids = new Set((params ?? []) as number[]);
          return [...partDetails.values()].flat().filter((r) => ids.has(r.record_id)) as never;
        }
        return [...records.values()] as never;
      },
      getFirstSync(_sql, params) {
        const row = records.get(params[0] as number);
        if (!row) {
          return null as never;
        }
        const detail = details.get(row.id as number);
        const brakeDetail = brakeDetails.get(row.id as number);
        const tireDetail = tireDetails.get(row.id as number);
        return {
          ...row,
          oil_type: detail?.oil_type ?? null,
          oil_filter: detail?.oil_filter ?? null,
          oil_filter_included: detail?.oil_filter_included ?? null,
          liters: detail?.liters ?? null,
          brake_work: brakeDetail?.work ?? null,
          brake_axle: brakeDetail?.axle ?? null,
          tire_work: tireDetail?.work ?? null,
          tire_positions: tireDetail?.positions ?? null,
          tire_brand: tireDetail?.brand ?? null,
          tire_size: tireDetail?.size ?? null,
        } as never;
      },
    };
    return { db, records, details, brakeDetails, tireDetails, partDetails, vehicles };
  }

  const storedOilRow = { ...recordRow, category: 'oil' };
  const storedDetail = {
    record_id: 3,
    oil_type: '5W-30',
    oil_filter: 'Bosch P7157',
    liters: 4.5,
  };

  it('create rolls back the main record when the detail write fails', () => {
    const { db, records, details } = statefulDb({}, 'detailInsert');

    expect(() =>
      createMaintenanceRecord(db, { ...newRecord, oil: storedDetailToOil(storedDetail) }),
    ).toThrow('detail insert failed');
    expect(records.size).toBe(0);
    expect(details.size).toBe(0);
  });

  it('update keeps the previous record and detail when the detail write fails', () => {
    const { db, records, details } = statefulDb(
      { records: [storedOilRow], details: [storedDetail] },
      'detailInsert',
    );

    expect(() =>
      updateMaintenanceRecord(db, 3, {
        category: 'oil',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: 46000,
        cost: 120,
        provider: 'New Shop',
        notes: 'changed',
        oil: { oilType: '0W-20', oilFilter: null, oilFilterIncluded: false, liters: 5 },
      }),
    ).toThrow('detail insert failed');

    const row = records.get(3);
    expect(row?.performed_at).toBe('2026-01-15T00:00:00.000Z');
    expect(row?.cost).toBe(89.9);
    expect(details.get(3)).toEqual(storedDetail);
  });

  it('oil-to-other-category failure keeps the previous record and detail', () => {
    const { db, records, details } = statefulDb(
      { records: [storedOilRow], details: [storedDetail] },
      'detailDelete',
    );

    expect(() =>
      updateMaintenanceRecord(db, 3, {
        category: 'brakes',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: 46000,
        cost: null,
        provider: null,
        notes: null,
      }),
    ).toThrow('detail delete failed');

    expect(records.get(3)?.category).toBe('oil');
    expect(records.get(3)?.performed_at).toBe('2026-01-15T00:00:00.000Z');
    expect(details.get(3)).toEqual(storedDetail);
  });

  it('valid create and update still commit record and detail together', () => {
    const { db, records, details } = statefulDb();

    const created = createMaintenanceRecord(db, {
      ...newRecord,
      oil: { oilType: '5W-30', oilFilter: 'Bosch P7157', oilFilterIncluded: true, liters: 4.5 },
    });
    expect(records.get(created.id)?.category).toBe('oil');
    expect(details.get(created.id)?.oil_type).toBe('5W-30');
    expect(created.oil?.liters).toBe(4.5);

    updateMaintenanceRecord(db, created.id, {
      category: 'brakes',
      performedAt: '2026-02-01T00:00:00.000Z',
      odometerKm: 46000,
      cost: null,
      provider: null,
      notes: null,
    });
    expect(records.get(created.id)?.category).toBe('brakes');
    expect(details.has(created.id)).toBe(false);
  });

  describe('vehicle odometer sync', () => {
    const vehicle = { id: 7, odometer_km: 165550 };
    const oilRow = { ...recordRow, category: 'oil' };

    it('create at 190000 advances the vehicle odometer in the same transaction', () => {
      const { db, vehicles } = statefulDb({ vehicles: [vehicle] });

      createMaintenanceRecord(db, { ...newRecord, odometerKm: 190000 });

      expect(vehicles.get(7)?.odometer_km).toBe(190000);
    });

    it('create with a lower odometer never moves the vehicle backwards', () => {
      const { db, vehicles } = statefulDb({ vehicles: [vehicle] });

      createMaintenanceRecord(db, { ...newRecord, odometerKm: 45000 });
      expect(vehicles.get(7)?.odometer_km).toBe(165550);

      createMaintenanceRecord(db, { ...newRecord, odometerKm: null });
      expect(vehicles.get(7)?.odometer_km).toBe(165550);
    });

    it('update to a higher odometer advances the vehicle', () => {
      const { db, vehicles } = statefulDb({ records: [oilRow], vehicles: [vehicle] });

      updateMaintenanceRecord(db, 3, {
        category: 'oil',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: 190000,
        cost: null,
        provider: null,
        notes: null,
      });

      expect(vehicles.get(7)?.odometer_km).toBe(190000);
    });

    it('update to a lower odometer never moves the vehicle backwards', () => {
      const { db, vehicles } = statefulDb({
        records: [{ ...oilRow, odometer_km: 190000 }],
        vehicles: [{ id: 7, odometer_km: 190000 }],
      });

      updateMaintenanceRecord(db, 3, {
        category: 'oil',
        performedAt: '2026-02-01T00:00:00.000Z',
        odometerKm: 45000,
        cost: null,
        provider: null,
        notes: null,
      });

      expect(vehicles.get(7)?.odometer_km).toBe(190000);
    });

    it('writes the canonical kilometre value regardless of display unit', () => {
      const { db, vehicles } = statefulDb({
        vehicles: [{ id: 7, odometer_km: 165550 }],
      });

      // The record's odometerKm is already canonical km — stored verbatim.
      createMaintenanceRecord(db, { ...newRecord, odometerKm: 190000.5 });
      expect(vehicles.get(7)?.odometer_km).toBe(190000.5);
    });

    it('a failing vehicle update rolls back the whole create', () => {
      const { db, records, vehicles } = statefulDb({ vehicles: [vehicle] }, 'vehicleUpdate');

      expect(() => createMaintenanceRecord(db, { ...newRecord, odometerKm: 190000 })).toThrow(
        'vehicle update failed',
      );
      expect(records.size).toBe(0);
      expect(vehicles.get(7)?.odometer_km).toBe(165550);
    });

    it('a failing vehicle update rolls back the whole update', () => {
      const { db, records, vehicles } = statefulDb(
        { records: [oilRow], vehicles: [vehicle] },
        'vehicleUpdate',
      );

      expect(() =>
        updateMaintenanceRecord(db, 3, {
          category: 'oil',
          performedAt: '2026-02-01T00:00:00.000Z',
          odometerKm: 190000,
          cost: 120,
          provider: null,
          notes: null,
        }),
      ).toThrow('vehicle update failed');

      expect(records.get(3)?.performed_at).toBe('2026-01-15T00:00:00.000Z');
      expect(vehicles.get(7)?.odometer_km).toBe(165550);
    });
  });

  function storedDetailToOil(detail: DetailRow) {
    return {
      oilType: detail.oil_type,
      oilFilter: detail.oil_filter,
      oilFilterIncluded:
        detail.oil_filter_included == null ? null : detail.oil_filter_included === 1,
      liters: detail.liters,
    };
  }
});
