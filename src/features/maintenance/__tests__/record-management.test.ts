import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Alert } from 'react-native';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { confirmDeleteMaintenanceRecord } from '@/features/maintenance/record-actions';
import type { MaintenanceRecord, NewMaintenanceRecord } from '@/features/maintenance/types';
import {
  loadMaintenanceRecordData,
  useMaintenanceRecord,
  type MaintenanceScreenDatabase,
} from '@/features/maintenance/use-maintenance';
import {
  maintenanceRecordToFormValues,
  submitMaintenanceForm,
} from '@/features/maintenance/validation';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- official jest mock entry point
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// The screen triggers refresh via useFocusEffect; hook tests drive it manually.
jest.mock('expo-router', () => ({ useFocusEffect: jest.fn() }));

jest.mock('@/db/database', () => ({
  getDatabase: jest.fn(),
}));

const KEY = '@motorcare/last-vehicle-id';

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
  notes: 'Cambio 5W-30',
  created_at: '2026-01-15T10:00:00.000Z',
  updated_at: '2026-01-15T10:00:00.000Z',
} as const;

const record: MaintenanceRecord = {
  id: 3,
  vehicleId: 7,
  category: 'oil',
  performedAt: '2026-01-15',
  odometerKm: 45000,
  cost: 89.9,
  provider: 'Taller Norte',
  atWorkshop: null,
  serviceLocation: 'unknown',
  notes: 'Cambio 5W-30',
  oil: null,
  brakes: null,
  tires: null,
  parts: null,
  createdAt: '2026-01-15T10:00:00.000Z',
  updatedAt: '2026-01-15T10:00:00.000Z',
};

interface RecordedCall {
  sql: string;
  params?: unknown[];
}

function fakeDb(opts: { vehicleRow?: unknown; recordRow?: unknown; recordRows?: unknown[] } = {}) {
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
      if (sql.includes('maintenance_records')) {
        return (opts.recordRow === undefined ? recordRow : opts.recordRow) as never;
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

describe('loadMaintenanceRecordData', () => {
  it('loads a record resolved through its own vehicle', async () => {
    // No stored selection needed — the record identifies its vehicle.
    const { db, calls } = fakeDb();

    const data = await loadMaintenanceRecordData(db, 3);

    expect(data.vehicle?.id).toBe(7);
    expect(data.record?.id).toBe(3);
    expect(data.record?.category).toBe('oil');
    const lookup = calls.find((c) => c.sql.includes('maintenance_records'));
    expect(lookup?.params).toEqual([3]);
  });

  it('resolves the record vehicle even when another was consulted last', async () => {
    await AsyncStorage.setItem(KEY, '9');
    const { db } = fakeDb({ recordRow: { ...recordRow, vehicle_id: 7 } });

    const data = await loadMaintenanceRecordData(db, 3);

    expect(data.vehicle?.id).toBe(7);
    expect(data.record?.id).toBe(3);
  });

  it('returns nulls when the record does not exist', async () => {
    const { db } = fakeDb({ recordRow: null });

    const data = await loadMaintenanceRecordData(db, 99);

    expect(data.vehicle).toBeNull();
    expect(data.record).toBeNull();
  });

  it('returns nulls when the record vehicle is archived or missing', async () => {
    const { db } = fakeDb({
      vehicleRow: { ...vehicleRow, archived_at: '2026-02-01T00:00:00.000Z' },
    });

    const data = await loadMaintenanceRecordData(db, 3);

    expect(data.vehicle).toBeNull();
    expect(data.record).toBeNull();
  });
});

describe('maintenanceRecordToFormValues', () => {
  it('pre-fills every field for a km vehicle', () => {
    const values = maintenanceRecordToFormValues(record, 'km');

    expect(values).toEqual({
      category: 'oil',
      performedAt: '2026-01-15',
      odometer: '45000',
      cost: '89.9',
      provider: 'Taller Norte',
      // A stored NULL pre-fills "not specified" — never collapses to DIY.
      atWorkshop: null,
      serviceLocation: 'unknown',
      notes: 'Cambio 5W-30',
      oilType: '',
      oilFilter: '',
      oilFilterIncluded: false,
      oilLiters: '',
      partComponents: [],
      partCustom: '',
      partWork: null,
      brakeWork: [],
      brakeAxle: null,
      tireWork: [],
      tirePositions: [],
      tireBrand: '',
      tireSize: '',
    });
  });

  it('converts canonical km to miles for a mi vehicle', () => {
    const miRecord = { ...record, odometerKm: 160.9344 };

    const values = maintenanceRecordToFormValues(miRecord, 'mi');

    expect(values.odometer).toBe('100');
  });

  it('pre-fills oil details when the record has them', () => {
    const oilRecord = {
      ...record,
      oil: { oilType: '5W-30', oilFilter: 'Bosch P7157', oilFilterIncluded: null, liters: 4.5 },
      brakes: null,
      tires: null,
      parts: null,
    };

    const values = maintenanceRecordToFormValues(oilRecord, 'km');

    expect(values.oilType).toBe('5W-30');
    expect(values.oilFilter).toBe('Bosch P7157');
    expect(values.oilLiters).toBe('4.5');
  });

  it('maps nullable fields to empty strings', () => {
    const sparse = { ...record, odometerKm: null, cost: null, provider: null, notes: null };

    const values = maintenanceRecordToFormValues(sparse, 'km');

    expect(values.odometer).toBe('');
    expect(values.cost).toBe('');
    expect(values.provider).toBe('');
    expect(values.notes).toBe('');
  });
});

describe('edit submit', () => {
  it('round-trips mi pre-fill back to canonical km', async () => {
    const miRecord = { ...record, odometerKm: 160.9344 };
    const values = maintenanceRecordToFormValues(miRecord, 'mi');
    let persisted: NewMaintenanceRecord | undefined;

    const result = await submitMaintenanceForm(values, 7, 'mi', (data) => {
      persisted = data;
    });

    expect(result).toEqual({ ok: true });
    // 100 mi canonizes at metre precision: 160.934 km (was asserted to 6 decimals).
    expect(persisted?.odometerKm).toBe(160.934);
  });

  it('keeps the exact canonical km when the odometer text was never edited', async () => {
    const stored = { ...record, odometerKm: 45000.0006 };
    const values = maintenanceRecordToFormValues(stored, 'mi');
    let persisted: NewMaintenanceRecord | undefined;

    const result = await submitMaintenanceForm(
      values,
      7,
      'mi',
      (data) => {
        persisted = data;
      },
      { edited: false, originalKm: stored.odometerKm },
    );

    expect(result).toEqual({ ok: true });
    expect(persisted?.odometerKm).toBe(45000.0006);
  });

  it('converts the edited odometer text when the user changed it', async () => {
    const values = maintenanceRecordToFormValues(record, 'mi');
    values.odometer = '200';
    let persisted: NewMaintenanceRecord | undefined;

    await submitMaintenanceForm(
      values,
      7,
      'mi',
      (data) => {
        persisted = data;
      },
      { edited: true, originalKm: record.odometerKm },
    );

    expect(persisted?.odometerKm).toBe(321.869);
  });
});

describe('confirmDeleteMaintenanceRecord', () => {
  const t = (key: string) => key;

  function openDialog(deps: { deleteRecord: jest.Mock; onDeleted: jest.Mock; onError: jest.Mock }) {
    const alertSpy = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    confirmDeleteMaintenanceRecord({ t, recordId: 3, ...deps });
    expect(alertSpy).toHaveBeenCalledWith(
      'maintenance.deleteTitle',
      'maintenance.deleteMessage',
      expect.any(Array),
    );
    const buttons = alertSpy.mock.calls[0][2] ?? [];
    return { alertSpy, buttons };
  }

  it('deletes and reports success when the user confirms', () => {
    const deleteRecord = jest.fn();
    const onDeleted = jest.fn();
    const onError = jest.fn();
    const { buttons } = openDialog({ deleteRecord, onDeleted, onError });

    const confirm = buttons.find((b) => b.style === 'destructive');
    confirm?.onPress?.();

    expect(deleteRecord).toHaveBeenCalledWith(3);
    expect(onDeleted).toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('does nothing when the user cancels', () => {
    const deleteRecord = jest.fn();
    const onDeleted = jest.fn();
    const onError = jest.fn();
    const { buttons } = openDialog({ deleteRecord, onDeleted, onError });

    const cancel = buttons.find((b) => b.style === 'cancel');
    cancel?.onPress?.();

    expect(deleteRecord).not.toHaveBeenCalled();
    expect(onDeleted).not.toHaveBeenCalled();
    expect(onError).not.toHaveBeenCalled();
  });

  it('reports the error and does not navigate when delete fails', () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    const deleteRecord = jest.fn(() => {
      throw new Error('sqlite locked');
    });
    const onDeleted = jest.fn();
    const onError = jest.fn();
    const { buttons } = openDialog({ deleteRecord, onDeleted, onError });

    const confirm = buttons.find((b) => b.style === 'destructive');
    confirm?.onPress?.();

    expect(onDeleted).not.toHaveBeenCalled();
    expect(onError).toHaveBeenCalled();
  });
});

describe('useMaintenanceRecord — refresh after edits and deletes', () => {
  it('picks up edited values on refresh and shows not-found after delete', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await AsyncStorage.setItem(KEY, '7');

    // Mutable row simulates the db changing under the hook.
    let currentRow: unknown = { ...recordRow };
    const { db } = fakeDb();
    db.getFirstSync = ((sql: string, params: unknown[]) => {
      if (sql.includes('maintenance_records')) {
        return currentRow as never;
      }
      return vehicleRow as never;
    }) as MaintenanceScreenDatabase['getFirstSync'];
    const database = jest.requireMock<{ getDatabase: jest.Mock }>('@/db/database');
    database.getDatabase.mockReturnValue(db);

    type HookState = ReturnType<typeof useMaintenanceRecord>;
    let latest: HookState | null = null;
    function Probe() {
      latest = useMaintenanceRecord(3);
      return null;
    }
    await act(async () => {
      create(createElement(Probe));
    });
    const state = () => {
      if (!latest) throw new Error('hook state not captured');
      return latest as HookState;
    };

    // Initial load surfaces the stored record.
    await act(async () => {
      await state().refresh();
    });
    expect(state().record?.cost).toBe(89.9);

    // After an edit, refresh reflects the updated row.
    currentRow = { ...recordRow, cost: 120, updated_at: '2026-01-16T10:00:00.000Z' };
    await act(async () => {
      await state().refresh();
    });
    expect(state().record?.cost).toBe(120);

    // After a delete, refresh lands on the honest not-found state.
    currentRow = null;
    await act(async () => {
      await state().refresh();
    });
    expect(state().record).toBeNull();
    expect(state().error).toBe(false);
    // The vehicle resolves through the record — without it, honest not-found.
    expect(state().vehicle).toBeNull();
  });
});
