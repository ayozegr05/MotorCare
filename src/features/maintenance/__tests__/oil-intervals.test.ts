import { describe, expect, it, jest } from '@jest/globals';

import {
  getOilMaintenanceConfig,
  listUsedOilTypes,
  oilConfigToFormValues,
  saveOilMaintenanceConfig,
  validateOilIntervals,
} from '@/features/maintenance/oil-intervals';
import type { MaintenanceDatabase } from '@/features/maintenance/repository';
import { loadOilMaintenanceData } from '@/features/maintenance/use-maintenance';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- official jest mock entry point
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

const configRow = {
  vehicle_id: 7,
  oil_type: '10W-40',
  oil_change_km: 15000,
  oil_change_days: 365,
  level_check_km: 5000,
  level_check_days: 90,
  updated_at: '2026-01-10T00:00:00.000Z',
};

interface RecordedCall {
  sql: string;
  params?: unknown[];
}

function createFakeDb(rows: Record<string, unknown>[] = []) {
  const calls: RecordedCall[] = [];
  const db: MaintenanceDatabase = {
    runSync(sql, params) {
      calls.push({ sql, params });
      return { lastInsertRowId: 0 };
    },
    getAllSync(sql, params) {
      calls.push({ sql, params });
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

describe('getOilMaintenanceConfig', () => {
  it('scopes the query by vehicle_id and maps the row', () => {
    const { db, calls } = createFakeDb([configRow]);
    const config = getOilMaintenanceConfig(db, 7);

    expect(calls[0].sql).toContain('FROM vehicle_oil_maintenance');
    expect(calls[0].sql).toContain('WHERE vehicle_id = ?');
    expect(calls[0].params).toEqual([7]);
    expect(config).toEqual({
      oilType: '10W-40',
      oilChangeKm: 15000,
      oilChangeDays: 365,
      levelCheckKm: 5000,
      levelCheckDays: 90,
    });
  });

  it('returns null when the vehicle has no config row', () => {
    const { db } = createFakeDb();
    expect(getOilMaintenanceConfig(db, 7)).toBeNull();
  });
});

describe('listUsedOilTypes', () => {
  it('queries configs and oil-detail records together, most used first', () => {
    const { db, calls } = createFakeDb([
      { oil_type: '10W-40', uses: 5 },
      { oil_type: '5W-30', uses: 2 },
      { oil_type: 'Motul 7100 10W-40', uses: 1 },
    ]);

    const types = listUsedOilTypes(db);

    expect(calls[0].sql).toContain('FROM vehicle_oil_maintenance');
    expect(calls[0].sql).toContain('maintenance_oil_details');
    expect(calls[0].sql).toContain('COLLATE NOCASE');
    expect(calls[0].sql).toContain('ORDER BY uses DESC');
    expect(types).toEqual(['10W-40', '5W-30', 'Motul 7100 10W-40']);
  });

  it('caps the result at the chip maximum', () => {
    const { db } = createFakeDb(
      Array.from({ length: 8 }, (_, i) => ({ oil_type: `TYPE-${i}`, uses: 8 - i })),
    );

    expect(listUsedOilTypes(db)).toHaveLength(6);
  });
});

describe('saveOilMaintenanceConfig', () => {
  it('upserts with bound parameters', () => {
    const { db, calls } = createFakeDb();
    saveOilMaintenanceConfig(
      db,
      7,
      {
        oilType: '5W-30',
        oilChangeKm: 15000,
        oilChangeDays: 365,
        levelCheckKm: null,
        levelCheckDays: null,
      },
      '2026-01-10T00:00:00.000Z',
    );

    expect(calls[0].sql).toContain('INSERT INTO vehicle_oil_maintenance');
    expect(calls[0].sql).toContain('ON CONFLICT (vehicle_id) DO UPDATE');
    expect(calls[0].params).toEqual([
      7,
      '5W-30',
      15000,
      365,
      null,
      null,
      '2026-01-10T00:00:00.000Z',
    ]);
    expect(calls[0].sql).not.toContain('15000');
  });

  it('deletes the row when every interval is null', () => {
    const { db, calls } = createFakeDb();
    saveOilMaintenanceConfig(db, 7, {
      oilType: null,
      oilChangeKm: null,
      oilChangeDays: null,
      levelCheckKm: null,
      levelCheckDays: null,
    });

    expect(calls).toHaveLength(1);
    expect(calls[0].sql).toContain('DELETE FROM vehicle_oil_maintenance');
    expect(calls[0].params).toEqual([7]);
    expect(calls.some((c) => c.sql.includes('INSERT'))).toBe(false);
  });

  it('persists a partially configured mix of values and nulls', () => {
    const { db, calls } = createFakeDb();
    saveOilMaintenanceConfig(db, 7, {
      oilType: null,
      oilChangeKm: null,
      oilChangeDays: 180,
      levelCheckKm: null,
      levelCheckDays: null,
    });

    expect(calls[0].params).toEqual([7, null, null, 180, null, null, expect.any(String)]);
  });
});

describe('validateOilIntervals', () => {
  const empty = {
    oilType: '',
    oilChangeKm: '',
    oilChangeTime: '',
    oilChangeUnit: 'months' as const,
    levelCheckTime: '',
    levelCheckUnit: 'months' as const,
  };

  it('maps all-empty input to a fully null config', () => {
    const result = validateOilIntervals(empty, 'km');
    expect(result).toEqual({
      success: true,
      data: {
        oilType: null,
        oilChangeKm: null,
        oilChangeDays: null,
        levelCheckKm: null,
        levelCheckDays: null,
      },
    });
  });

  it('parses configured values: km pass through, months store as days (×30)', () => {
    const result = validateOilIntervals(
      {
        oilType: '10W-40',
        oilChangeKm: '15000',
        oilChangeTime: '12',
        oilChangeUnit: 'months',
        levelCheckTime: '3',
        levelCheckUnit: 'months',
      },
      'km',
    );
    expect(result).toEqual({
      success: true,
      data: {
        oilType: '10W-40',
        oilChangeKm: 15000,
        oilChangeDays: 360,
        levelCheckKm: null,
        levelCheckDays: 90,
      },
    });
  });

  it('stores exact days when the day unit is selected', () => {
    const result = validateOilIntervals(
      { ...empty, oilChangeTime: '165', oilChangeUnit: 'days' },
      'km',
    );
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.oilChangeDays).toBe(165);
    }
  });

  it('converts distance intervals to canonical km when the unit is miles', () => {
    const result = validateOilIntervals({ ...empty, oilChangeKm: '10000' }, 'mi');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.oilChangeKm).toBe(16093.44);
    }
  });

  it('persists the exact canonical km after a km → mi → km round-trip', () => {
    // 5000 km prefilled as "3106.856" mi must store 5000, not 5000.000062464001.
    const result = validateOilIntervals({ ...empty, oilChangeKm: '3106.856' }, 'mi');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.oilChangeKm).toBe(5000);
    }
  });

  it.each(['0', '-500', 'abc'])('rejects invalid distance value %s', (raw) => {
    const result = validateOilIntervals({ ...empty, oilChangeKm: raw }, 'km');
    expect(result).toEqual({ success: false, errors: { oilChangeKm: 'invalidInterval' } });
  });

  it.each(['0', '-3', 'abc', '6.5'])('rejects invalid months value %s', (raw) => {
    const result = validateOilIntervals({ ...empty, oilChangeTime: raw }, 'km');
    expect(result).toEqual({ success: false, errors: { oilChangeTime: 'invalidInterval' } });
  });

  it.each(['0', '-7', 'abc', '12.5'])('rejects invalid days value %s', (raw) => {
    const result = validateOilIntervals(
      { ...empty, levelCheckTime: raw, levelCheckUnit: 'days' },
      'km',
    );
    expect(result).toEqual({ success: false, errors: { levelCheckTime: 'invalidInterval' } });
  });

  it('accepts decimal comma input', () => {
    const result = validateOilIntervals({ ...empty, oilChangeKm: '5000,5' }, 'km');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.oilChangeKm).toBe(5000.5);
    }
  });
});

describe('loadOilMaintenanceData', () => {
  const oilRecordRow = {
    id: 9,
    vehicle_id: 7,
    category: 'oil',
    performed_at: '2026-01-05',
    odometer_km: 44000,
    cost: null,
    provider: null,
    notes: null,
    created_at: '2026-01-05T10:00:00.000Z',
    updated_at: '2026-01-05T10:00:00.000Z',
    oil_type: null,
    oil_filter: null,
    liters: null,
  };

  it('returns config and the latest oil record scoped to the vehicle', async () => {
    const calls: RecordedCall[] = [];
    const db: MaintenanceDatabase = {
      runSync(sql, params) {
        calls.push({ sql, params });
        return { lastInsertRowId: 0 };
      },
      getAllSync: () => [] as never,
      getFirstSync(sql, params) {
        calls.push({ sql, params });
        if (sql.includes('vehicle_oil_maintenance')) {
          return configRow as never;
        }
        return oilRecordRow as never;
      },
      withTransactionSync(task) {
        task();
      },
    };

    const data = await loadOilMaintenanceData(db, 7);

    expect(data.config?.oilChangeKm).toBe(15000);
    expect(data.lastOilRecord?.id).toBe(9);
    expect(data.lastOilRecord?.odometerKm).toBe(44000);
    const recordQuery = calls.find((c) => c.sql.includes('FROM maintenance_records'));
    expect(recordQuery?.sql).toContain('category = ?');
    expect(recordQuery?.params).toEqual([7, 'oil']);
    expect(recordQuery?.sql).toContain('ORDER BY performed_at DESC');
    expect(recordQuery?.sql).toContain('LIMIT 1');
  });
});

describe('oilConfigToFormValues', () => {
  it('maps null config to empty strings', () => {
    expect(oilConfigToFormValues(null, 'km')).toEqual({
      oilType: '',
      oilChangeKm: '',
      oilChangeTime: '',
      oilChangeUnit: 'months',
      levelCheckTime: '',
      levelCheckUnit: 'months',
    });
  });

  it('pre-fills stored values: km in the preferred unit, days that divide evenly as months', () => {
    const values = oilConfigToFormValues(
      {
        oilType: '5W-30',
        oilChangeKm: 16093.44,
        oilChangeDays: 365,
        levelCheckKm: 5000,
        levelCheckDays: 90,
      },
      'mi',
    );
    expect(values.oilType).toBe('5W-30');
    expect(values.oilChangeKm).toBe('10000');
    // 365 d is not a whole number of months — shown honestly as days.
    expect(values.oilChangeTime).toBe('365');
    expect(values.oilChangeUnit).toBe('days');
    // 90 d = exactly 3 months.
    expect(values.levelCheckTime).toBe('3');
    expect(values.levelCheckUnit).toBe('months');
  });
});
