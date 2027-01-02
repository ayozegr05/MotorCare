import { describe, expect, it } from '@jest/globals';

import type { MaintenanceDatabase } from '@/features/maintenance/repository';
import {
  createManualReminder,
  deleteManualReminder,
  getManualReminder,
  listManualRemindersForVehicle,
  updateManualReminder,
} from '@/features/reminders/repository';
import type { NewManualReminder } from '@/features/reminders/types';

interface RecordedCall {
  sql: string;
  params?: unknown[];
}

function createFakeDb(rows: Record<string, unknown>[] = []) {
  const calls: RecordedCall[] = [];
  const db: MaintenanceDatabase = {
    runSync(sql, params) {
      calls.push({ sql, params });
      return { lastInsertRowId: 9 };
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

const row = {
  id: 9,
  vehicle_id: 7,
  title: 'Correa de distribución',
  notes: 'Revisar tensor',
  cadence_value: 5,
  cadence_unit: 'years',
  last_done_at: '2022-03-20',
  last_done_km: 198000,
  active: 1,
  last_record_id: null,
  postponed_until: null,
  baseline_origin: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

const draft: NewManualReminder = {
  vehicleId: 7,
  title: 'Correa de distribución',
  notes: 'Revisar tensor',
  cadenceValue: 5,
  cadenceUnit: 'years',
  lastDoneAt: '2022-03-20',
  lastDoneKm: 198000,
  lastRecordId: null,
  baselineOrigin: null,
};

describe('manual reminder repository', () => {
  it('lists reminders scoped by vehicle and maps rows', () => {
    const { db, calls } = createFakeDb([row]);
    const list = listManualRemindersForVehicle(db, 7);
    expect(calls[0].sql).toContain('WHERE vehicle_id = ?');
    expect(calls[0].params).toEqual([7]);
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({
      id: 9,
      vehicleId: 7,
      title: 'Correa de distribución',
      cadenceValue: 5,
      cadenceUnit: 'years',
      lastDoneAt: '2022-03-20',
      lastDoneKm: 198000,
    });
  });

  it('reads one reminder by id and returns null when missing', () => {
    const { db } = createFakeDb([row]);
    expect(getManualReminder(db, 9)?.title).toBe('Correa de distribución');
    const empty = createFakeDb([]);
    expect(getManualReminder(empty.db, 9)).toBeNull();
  });

  it('inserts with bound parameters and returns the new id', () => {
    const { db, calls } = createFakeDb();
    const created = createManualReminder(db, draft, '2026-06-01T00:00:00.000Z');
    expect(calls[0].sql).toContain('INSERT INTO reminders');
    expect(calls[0].params).toEqual([
      7,
      'Correa de distribución',
      'Revisar tensor',
      5,
      'years',
      '2022-03-20',
      198000,
      1,
      null,
      null,
      '2026-06-01T00:00:00.000Z',
      '2026-06-01T00:00:00.000Z',
    ]);
    expect(created.id).toBe(9);
  });

  it('updates every mutable field by id', () => {
    const { db, calls } = createFakeDb();
    updateManualReminder(db, 9, draft, '2026-06-01T00:00:00.000Z');
    expect(calls[0].sql).toContain('UPDATE reminders SET');
    expect(calls[0].params?.at(-2)).toBe('2026-06-01T00:00:00.000Z');
    expect(calls[0].params?.at(-1)).toBe(9);
    expect(calls[0].params?.[7]).toBe(1);
  });

  it('persists the linked record on create and rewrites it on update', () => {
    const { db, calls } = createFakeDb();
    createManualReminder(db, { ...draft, lastRecordId: 42 });
    expect(calls[0].params?.[8]).toBe(42);
    updateManualReminder(db, 9, { ...draft, lastRecordId: 77 });
    expect(calls[1].params?.[8]).toBe(77);
  });

  it('round-trips the started_now origin flag', () => {
    const { db, calls } = createFakeDb();
    createManualReminder(db, { ...draft, baselineOrigin: 'started_now' });
    expect(calls[0].params?.[9]).toBe('started_now');
    updateManualReminder(db, 9, { ...draft, baselineOrigin: 'started_now' });
    expect(calls[1].params?.[9]).toBe('started_now');
  });

  it('persists the explicit none decision', () => {
    const { db, calls } = createFakeDb();
    createManualReminder(db, { ...draft, baselineOrigin: 'none' });
    expect(calls[0].params?.[9]).toBe('none');
  });

  it('deletes by id', () => {
    const { db, calls } = createFakeDb();
    deleteManualReminder(db, 9);
    expect(calls[0].sql).toBe('DELETE FROM reminders WHERE id = ?');
    expect(calls[0].params).toEqual([9]);
  });
});
