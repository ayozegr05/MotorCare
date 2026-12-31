import { describe, expect, it } from '@jest/globals';

import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  recordBucket,
} from '@/features/maintenance/record-filter';
import type { MaintenanceRecord, ServiceLocation } from '@/features/maintenance/types';

function record(
  id: number,
  category: MaintenanceRecord['category'],
  serviceLocation: ServiceLocation = 'unknown',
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
    serviceLocation,
    notes: null,
    oil: null,
    brakes: null,
    tires: null,
    parts: null,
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
    expect(recordBucket(record(1, 'parts', 'workshop', true))).toBe('workshop');
  });

  it('buckets any workshop-done record as workshop, whatever its category', () => {
    expect(recordBucket(record(1, 'oil', 'workshop'))).toBe('workshop');
    expect(recordBucket(record(1, 'brakes', 'workshop'))).toBe('workshop');
    expect(recordBucket(record(1, 'tires', 'workshop'))).toBe('workshop');
  });

  it.each<ServiceLocation>(['own', 'unknown'])(
    'keeps a parts record with serviceLocation %s in parts',
    (location) => {
      expect(recordBucket(record(1, 'parts', location))).toBe('parts');
    },
  );

  it('never reinterprets a stored inspection record as workshop', () => {
    expect(recordBucket(record(1, 'inspection'))).toBe('inspection');
  });
});

describe('workshop filter bucket', () => {
  const records = [
    record(1, 'parts', 'workshop', true), // workshop repair — Piezas AND Taller
    record(2, 'parts', 'own', false), // DIY part
    record(3, 'parts'), // legacy part, location unset
    record(4, 'inspection'), // legacy inspection — never "workshop"
    record(5, 'oil'), // DIY oil change
    record(6, 'oil', 'workshop'), // oil change at a shop — Aceite AND Taller
    record(7, 'brakes', 'workshop'), // brakes job at a shop — Frenos AND Taller
    record(8, 'tires', 'workshop'), // tires at a shop — Neumáticos AND Taller
  ];

  it('Taller lists every workshop-done record across categories', () => {
    expect(filterRecordsByCategory(records, 'workshop').map((r) => r.id)).toEqual([1, 6, 7, 8]);
  });

  it('Piezas keeps every parts record — workshop-done included', () => {
    expect(filterRecordsByCategory(records, 'parts').map((r) => r.id)).toEqual([1, 2, 3]);
  });

  it('a workshop-done part appears in Piezas AND Taller — same row, no copy', () => {
    const inParts = filterRecordsByCategory(records, 'parts');
    const inWorkshop = filterRecordsByCategory(records, 'workshop');
    expect(inParts.find((r) => r.id === 1)).toBe(records[0]);
    expect(inWorkshop.find((r) => r.id === 1)).toBe(records[0]);
  });

  it('category buckets also keep their workshop-done rows', () => {
    expect(filterRecordsByCategory(records, 'oil').map((r) => r.id)).toEqual([5, 6]);
    expect(filterRecordsByCategory(records, 'brakes').map((r) => r.id)).toEqual([7]);
    expect(filterRecordsByCategory(records, 'tires').map((r) => r.id)).toEqual([8]);
  });

  it('keeps legacy inspection rows under Inspección', () => {
    expect(filterRecordsByCategory(records, 'inspection').map((r) => r.id)).toEqual([4]);
  });

  it('lists exactly the five approved tabs — inspection gets none', () => {
    expect(MAINTENANCE_FILTERS).toEqual(['oil', 'brakes', 'tires', 'parts', 'workshop']);
    expect(MAINTENANCE_FILTERS).not.toContain('inspection');
  });
});
