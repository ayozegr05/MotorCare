import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import {
  loadMaintenanceData,
  useMaintenanceRecords,
  useOilMaintenance,
  type MaintenanceScreenDatabase,
} from '@/features/maintenance/use-maintenance';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- official jest mock entry point
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The screen triggers refresh via useFocusEffect; hook tests drive it manually.
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

// getDatabase is module-mocked so refresh can be pointed at the fake db.
jest.mock('@/db/database', () => ({
  getDatabase: jest.fn(),
}));

const LAST_KEY = '@motorcare/last-vehicle-id';
const IDS_KEY = '@motorcare/active-vehicle-ids';

const vehicleRow = {
  id: 7,
  vehicle_type: 'car',
  make: 'Mercedes-Benz',
  model: 'GLS',
  year: 2023,
  engine: '3.0',
  fuel_type: 'petrol',
  odometer_km: 45000,
  preferred_distance_unit: 'km',
  photo_uri: null,
  notes: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  archived_at: null,
} as const;

const recordRow = {
  id: 3,
  vehicle_id: 7,
  category: 'oil',
  performed_at: '2026-01-15',
  odometer_km: 45000,
  cost: 89.9,
  provider: 'Taller Norte',
  notes: null,
  created_at: '2026-01-15T10:00:00.000Z',
  updated_at: '2026-01-15T10:00:00.000Z',
} as const;

interface RecordedCall {
  sql: string;
  params?: unknown[];
}

function fakeDb(opts: { vehicleRow?: unknown; recordRows?: unknown[] } = {}) {
  const calls: RecordedCall[] = [];
  const db: MaintenanceScreenDatabase = {
    runSync(sql, params) {
      calls.push({ sql, params });
      return { lastInsertRowId: 0 };
    },
    getAllSync(sql, params) {
      calls.push({ sql, params });
      return (opts.recordRows ?? [recordRow]) as never;
    },
    getFirstSync(sql, params) {
      calls.push({ sql, params });
      if (sql.includes('PRAGMA')) {
        return { user_version: 2 } as never;
      }
      return (opts.vehicleRow === undefined ? vehicleRow : opts.vehicleRow) as never;
    },
    withTransactionSync(task) {
      task();
    },
  };
  return { db, calls };
}

beforeEach(async () => {
  jest.clearAllMocks();
  await AsyncStorage.clear();
});

describe('loadMaintenanceData', () => {
  it('resolves the active vehicle and lists only its records', async () => {
    await AsyncStorage.setItem(LAST_KEY, '7');
    const { db, calls } = fakeDb();

    const data = await loadMaintenanceData(db);

    expect(data.vehicle?.id).toBe(7);
    expect(data.vehicle?.make).toBe('Mercedes-Benz');
    expect(data.records).toHaveLength(1);
    expect(data.records[0].category).toBe('oil');
    // Records are scoped to the resolved vehicle, not the whole table.
    const list = calls.find((c) => c.sql.includes('maintenance_records'));
    expect(list?.params).toEqual([7]);
  });

  it('falls back to the first active vehicle when nothing was consulted yet', async () => {
    await AsyncStorage.setItem(IDS_KEY, '[7]');
    const { db } = fakeDb();

    const data = await loadMaintenanceData(db);

    expect(data.vehicle?.id).toBe(7);
    expect(data.records).toHaveLength(1);
  });

  it('prefers the last consulted vehicle over the active set', async () => {
    await AsyncStorage.setItem(LAST_KEY, '7');
    await AsyncStorage.setItem(IDS_KEY, '[9]');
    const { db, calls } = fakeDb();

    const data = await loadMaintenanceData(db);

    expect(data.vehicle?.id).toBe(7);
    const list = calls.find((c) => c.sql.includes('maintenance_records'));
    expect(list?.params).toEqual([7]);
  });

  it('returns an honest empty state when no active vehicle exists', async () => {
    const { db, calls } = fakeDb();

    const data = await loadMaintenanceData(db);

    expect(data.vehicle).toBeNull();
    expect(data.records).toEqual([]);
    // No records query runs for another vehicle's data.
    expect(calls.some((c) => c.sql.includes('maintenance_records'))).toBe(false);
  });

  it('returns the empty state when the stored vehicle no longer exists', async () => {
    await AsyncStorage.setItem(LAST_KEY, '42');
    const { db, calls } = fakeDb({ vehicleRow: null });

    const data = await loadMaintenanceData(db);

    expect(data.vehicle).toBeNull();
    expect(data.records).toEqual([]);
    expect(calls.some((c) => c.sql.includes('maintenance_records'))).toBe(false);
  });

  it('returns an empty record list when the active vehicle has no history', async () => {
    await AsyncStorage.setItem(LAST_KEY, '7');
    const { db } = fakeDb({ recordRows: [] });

    const data = await loadMaintenanceData(db);

    expect(data.vehicle?.id).toBe(7);
    expect(data.records).toEqual([]);
  });

  it('loads an explicitly requested vehicle without touching the preference', async () => {
    // No stored selection — the picker opened /maintenance/vehicle/7 directly.
    const { db, calls } = fakeDb();

    const data = await loadMaintenanceData(db, 7);

    expect(data.vehicle?.id).toBe(7);
    const list = calls.find((c) => c.sql.includes('maintenance_records'));
    expect(list?.params).toEqual([7]);
  });

  it('surfaces an archived explicit selection as an honest empty state', async () => {
    const { db, calls } = fakeDb({
      vehicleRow: { ...vehicleRow, archived_at: '2026-02-01T00:00:00.000Z' },
    });

    const data = await loadMaintenanceData(db, 7);

    expect(data.vehicle).toBeNull();
    expect(data.records).toEqual([]);
    expect(calls.some((c) => c.sql.includes('maintenance_records'))).toBe(false);
  });

  it('surfaces a missing explicit selection as an honest empty state', async () => {
    const { db } = fakeDb({ vehicleRow: null });

    const data = await loadMaintenanceData(db, 42);

    expect(data.vehicle).toBeNull();
    expect(data.records).toEqual([]);
  });
});

describe('useMaintenanceRecords — load retry', () => {
  it('clears the error and shows loading immediately, then lands on loaded data', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await AsyncStorage.setItem(LAST_KEY, '7');

    // First load fails: getFirstSync throws for every query.
    const failing = fakeDb();
    failing.db.getFirstSync = () => {
      throw new Error('sqlite locked');
    };
    const { db: good } = fakeDb();
    const database = jest.requireMock<{ getDatabase: jest.Mock }>('@/db/database');
    database.getDatabase.mockReturnValue(failing.db);

    type HookState = ReturnType<typeof useMaintenanceRecords>;
    let latest: HookState | null = null;
    function Probe() {
      latest = useMaintenanceRecords();
      return null;
    }
    await act(async () => {
      create(createElement(Probe));
    });
    const state = () => {
      if (!latest) throw new Error('hook state not captured');
      return latest as HookState;
    };

    // Initial failure leaves error=true.
    await act(async () => {
      await state().refresh();
    });
    expect(state().error).toBe(true);
    expect(state().loading).toBe(false);

    // Retry: the error clears and loading switches on synchronously.
    database.getDatabase.mockReturnValue(good);
    let pending: Promise<void> | undefined;
    act(() => {
      pending = state().refresh();
    });
    expect(state().error).toBe(false);
    expect(state().loading).toBe(true);

    // A successful load finishes loading=false with the records available.
    await act(async () => {
      await pending;
    });
    expect(state().loading).toBe(false);
    expect(state().error).toBe(false);
    expect(state().vehicle?.id).toBe(7);
    expect(state().records).toHaveLength(1);
  });
});

const oilConfigRow = {
  vehicle_id: 7,
  oil_change_km: 15000,
  oil_change_days: 365,
  level_check_km: 5000,
  level_check_days: 90,
  updated_at: '2026-01-10T00:00:00.000Z',
};

const oilRecordRow = {
  ...recordRow,
  oil_type: '5W-30',
  oil_filter: 'Bosch P7157',
  liters: 4.5,
};

// Routes the two queries loadOilMaintenanceData issues; opts.fail simulates a
// broken store for error-path coverage.
function oilDb(opts: { fail?: boolean } = {}) {
  const db: MaintenanceScreenDatabase = {
    runSync: () => ({ lastInsertRowId: 0 }),
    getAllSync: () => [] as never,
    getFirstSync(sql) {
      if (opts.fail) {
        throw new Error('sqlite locked');
      }
      if (sql.includes('vehicle_oil_maintenance')) {
        return oilConfigRow as never;
      }
      if (sql.includes('maintenance_records')) {
        return oilRecordRow as never;
      }
      return null as never;
    },
    withTransactionSync(task) {
      task();
    },
  };
  return db;
}

describe('useOilMaintenance — load, error and retry', () => {
  type HookState = ReturnType<typeof useOilMaintenance>;

  async function mountHook() {
    let latest: HookState | null = null;
    function Probe() {
      latest = useOilMaintenance(7);
      return null;
    }
    await act(async () => {
      create(createElement(Probe));
    });
    return () => {
      if (!latest) throw new Error('hook state not captured');
      return latest as HookState;
    };
  }

  it('loads config and the latest oil record on the initial refresh', async () => {
    const database = jest.requireMock<{ getDatabase: jest.Mock }>('@/db/database');
    database.getDatabase.mockReturnValue(oilDb());
    const state = await mountHook();

    await act(async () => {
      await state().refresh();
    });

    expect(state().loading).toBe(false);
    expect(state().error).toBe(false);
    expect(state().config?.oilChangeKm).toBe(15000);
    expect(state().config?.levelCheckDays).toBe(90);
    expect(state().lastOilRecord?.id).toBe(3);
    expect(state().lastOilRecord?.odometerKm).toBe(45000);
  });

  it('surfaces a load error without treating null config as "no config"', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const database = jest.requireMock<{ getDatabase: jest.Mock }>('@/db/database');
    database.getDatabase.mockReturnValue(oilDb({ fail: true }));
    const state = await mountHook();

    await act(async () => {
      await state().refresh();
    });

    expect(state().error).toBe(true);
    expect(state().loading).toBe(false);
    // config stays null — only `error` distinguishes a failed load from an
    // honestly unconfigured vehicle, so the screen must not render the form.
    expect(state().config).toBeNull();
    expect(state().lastOilRecord).toBeNull();
  });

  it('shows loading during refresh, clears the error on retry and recovers', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const database = jest.requireMock<{ getDatabase: jest.Mock }>('@/db/database');
    database.getDatabase.mockReturnValue(oilDb({ fail: true }));
    const state = await mountHook();

    // First load fails.
    await act(async () => {
      await state().refresh();
    });
    expect(state().error).toBe(true);
    expect(state().loading).toBe(false);

    // Retry: error clears and loading switches on synchronously.
    database.getDatabase.mockReturnValue(oilDb());
    let pending: Promise<void> | undefined;
    act(() => {
      pending = state().refresh();
    });
    expect(state().error).toBe(false);
    expect(state().loading).toBe(true);

    // Recovery exposes config and the latest oil record again.
    await act(async () => {
      await pending;
    });
    expect(state().loading).toBe(false);
    expect(state().error).toBe(false);
    expect(state().config?.oilChangeKm).toBe(15000);
    expect(state().lastOilRecord?.id).toBe(3);
  });
});
