import { describe, expect, it, jest } from '@jest/globals';

import {
  getOilMaintenanceConfig,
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

describe('saveOilMaintenanceConfig', () => {
  it('upserts with bound parameters', () => {
    const { db, calls } = createFakeDb();
    saveOilMaintenanceConfig(
      db,
      7,
      { oilChangeKm: 15000, oilChangeDays: 365, levelCheckKm: null, levelCheckDays: null },
      '2026-01-10T00:00:00.000Z',
    );

    expect(calls[0].sql).toContain('INSERT INTO vehicle_oil_maintenance');
    expect(calls[0].sql).toContain('ON CONFLICT (vehicle_id) DO UPDATE');
    expect(calls[0].params).toEqual([7, 15000, 365, null, null, '2026-01-10T00:00:00.000Z']);
    expect(calls[0].sql).not.toContain('15000');
  });

  it('deletes the row when every interval is null', () => {
    const { db, calls } = createFakeDb();
    saveOilMaintenanceConfig(db, 7, {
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
      oilChangeKm: null,
      oilChangeDays: 180,
      levelCheckKm: null,
      levelCheckDays: null,
    });

    expect(calls[0].params).toEqual([7, null, 180, null, null, expect.any(String)]);
  });
});

describe('validateOilIntervals', () => {
  const empty = { oilChangeKm: '', oilChangeDays: '', levelCheckKm: '', levelCheckDays: '' };

  it('maps all-empty input to a fully null config', () => {
    const result = validateOilIntervals(empty, 'km');
    expect(result).toEqual({
      success: true,
      data: {
        oilChangeKm: null,
        oilChangeDays: null,
        levelCheckKm: null,
        levelCheckDays: null,
      },
    });
  });

  it('parses configured values and passes km through unchanged', () => {
    const result = validateOilIntervals(
      { oilChangeKm: '15000', oilChangeDays: '365', levelCheckKm: '5000', levelCheckDays: '90' },
      'km',
    );
    expect(result).toEqual({
      success: true,
      data: { oilChangeKm: 15000, oilChangeDays: 365, levelCheckKm: 5000, levelCheckDays: 90 },
    });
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
    const result = validateOilIntervals({ ...empty, levelCheckKm: '3106.856' }, 'mi');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.levelCheckKm).toBe(5000);
    }
  });

  it.each(['0', '-500', 'abc'])('rejects invalid distance value %s', (raw) => {
    const result = validateOilIntervals({ ...empty, oilChangeKm: raw }, 'km');
    expect(result).toEqual({ success: false, errors: { oilChangeKm: 'invalidInterval' } });
  });

  it.each(['0', '-30', 'abc', '90.5'])('rejects invalid days value %s', (raw) => {
    const result = validateOilIntervals({ ...empty, oilChangeDays: raw }, 'km');
    expect(result).toEqual({ success: false, errors: { oilChangeDays: 'invalidInterval' } });
  });

  it('accepts decimal comma input', () => {
    const result = validateOilIntervals({ ...empty, levelCheckKm: '5000,5' }, 'km');
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.levelCheckKm).toBe(5000.5);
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
      oilChangeKm: '',
      oilChangeDays: '',
      levelCheckKm: '',
      levelCheckDays: '',
    });
  });

  it('pre-fills stored values, converting km to the preferred unit', () => {
    const values = oilConfigToFormValues(
      { oilChangeKm: 16093.44, oilChangeDays: 365, levelCheckKm: 5000, levelCheckDays: null },
      'mi',
    );
    expect(values.oilChangeKm).toBe('10000');
    expect(values.oilChangeDays).toBe('365');
    expect(values.levelCheckKm).toBe('3106.856');
    expect(values.levelCheckDays).toBe('');
  });
});
