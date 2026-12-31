import { describe, expect, it } from '@jest/globals';

import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  recordBucket,
} from '@/features/maintenance/record-filter';
import type { MaintenanceRecord } from '@/features/maintenance/types';

function record(
  id: number,
  category: MaintenanceRecord['category'],
  atWorkshop: boolean | null = null,
): MaintenanceRecord {
  return {
    id,
    vehicleId: 1,
    category,
    performedAt: '2026-01-01',
    odometerKm: null,
    cost: null,
    provider: null,
    atWorkshop,
    notes: null,
    oil: null,
    brakes: null,
    tires: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
  };
}

describe('filterRecordsByCategory', () => {
  const records = [
    record(1, 'oil'),
    record(2, 'brakes'),
    record(3, 'oil'),
    record(4, 'inspection'),
  ];

  it('null returns the full history unchanged', () => {
    expect(filterRecordsByCategory(records, null)).toBe(records);
  });

  it('keeps only the selected category, preserving order', () => {
    expect(filterRecordsByCategory(records, 'oil').map((r) => r.id)).toEqual([1, 3]);
    expect(filterRecordsByCategory(records, 'brakes').map((r) => r.id)).toEqual([2]);
  });

  it('returns an empty list for a category without records', () => {
    expect(filterRecordsByCategory(records, 'tires')).toEqual([]);
  });
});

describe('recordBucket', () => {
  it('buckets a workshop-done parts record as workshop', () => {
    expect(recordBucket(record(1, 'parts', true))).toBe('workshop');
  });

  it.each([false, null])('keeps a parts record with atWorkshop %s in parts', (flag) => {
    expect(recordBucket(record(1, 'parts', flag))).toBe('parts');
  });

  it('never reinterprets a stored inspection record as workshop', () => {
    expect(recordBucket(record(1, 'inspection'))).toBe('inspection');
  });
});

describe('workshop filter bucket', () => {
  const records = [
    record(1, 'parts', true), // workshop repair
    record(2, 'parts', false), // DIY part
    record(3, 'parts', null), // legacy part, flag unset
    record(4, 'inspection'), // legacy inspection — never "workshop"
    record(5, 'oil'),
  ];

  it('shows only workshop-done parts under Taller', () => {
    expect(filterRecordsByCategory(records, 'workshop').map((r) => r.id)).toEqual([1]);
  });

  it('keeps DIY and unset parts under Piezas — never as Taller', () => {
    expect(filterRecordsByCategory(records, 'parts').map((r) => r.id)).toEqual([2, 3]);
  });

  it('keeps legacy inspection rows under Inspección', () => {
    expect(filterRecordsByCategory(records, 'inspection').map((r) => r.id)).toEqual([4]);
  });

  it('lists exactly the five approved tabs — inspection gets none', () => {
    expect(MAINTENANCE_FILTERS).toEqual(['oil', 'brakes', 'tires', 'parts', 'workshop']);
    expect(MAINTENANCE_FILTERS).not.toContain('inspection');
  });
});
