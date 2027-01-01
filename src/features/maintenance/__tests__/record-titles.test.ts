import { beforeAll, describe, expect, it } from '@jest/globals';
import { t } from 'i18next';

import { workshopRecordTitle } from '@/features/maintenance/record-titles';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { initTestI18n } from '@/i18n/test-i18n';

beforeAll(async () => {
  await initTestI18n('es');
});

function record(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  return {
    id: 1,
    vehicleId: 1,
    category: 'oil',
    performedAt: '2026-01-01',
    odometerKm: null,
    cost: null,
    provider: null,
    atWorkshop: null,
    serviceLocation: 'workshop',
    notes: null,
    oil: null,
    brakes: null,
    tires: null,
    parts: null,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    ...overrides,
  };
}

describe('workshopRecordTitle', () => {
  it('derives the oil title', () => {
    expect(workshopRecordTitle(record(), t)).toBe('Cambio de aceite');
  });

  it('derives the brakes title from its works', () => {
    const r = record({
      category: 'brakes',
      brakes: { work: ['discs'], axle: null },
    });
    expect(workshopRecordTitle(r, t)).toBe('Cambio de discos');
  });

  it('derives the tires title from its works', () => {
    const r = record({
      category: 'tires',
      tires: { work: ['repair'], positions: [], brand: null, size: null },
    });
    expect(workshopRecordTitle(r, t)).toBe('Reparación de neumáticos');
  });

  it('derives the parts title from components and work', () => {
    const r = record({
      category: 'parts',
      parts: { components: ['battery'], works: ['change'] },
    });
    expect(workshopRecordTitle(r, t)).toBe('Cambio de batería');
  });

  it('joins several works in list form for a parts record', () => {
    const r = record({
      category: 'parts',
      parts: { components: ['sparkPlugs', 'cables'], works: ['change', 'repair'] },
    });
    expect(workshopRecordTitle(r, t)).toBe('Cambio y reparación de bujías y cables');
  });

  it('lowercases a custom component mid-title but keeps it as title lead', () => {
    const mid = record({
      category: 'parts',
      parts: { components: ['coil', 'sparkPlugs', 'Defensa'], works: ['change', 'repair'] },
    });
    expect(workshopRecordTitle(mid, t)).toBe('Cambio y reparación de bobina, bujías y defensa');

    const lead = record({
      category: 'parts',
      parts: { components: ['Defensa'], works: [] },
    });
    expect(workshopRecordTitle(lead, t)).toBe('Defensa');
  });

  it('applies the Spanish y→e rule before an i-sound', () => {
    const r = record({
      category: 'parts',
      parts: { components: ['sparkPlugs', 'cables'], works: ['change', 'inspection'] },
    });
    expect(workshopRecordTitle(r, t)).toBe('Cambio e inspección de bujías y cables');
  });

  it('uses the description (first notes line) when the record has no details', () => {
    const r = record({
      category: 'parts',
      notes: 'Cambio de batería\n\nBatería instalada y comprobada',
    });
    expect(workshopRecordTitle(r, t)).toBe('Cambio de batería');
  });

  it('falls back to the generic title with neither details nor description', () => {
    const r = record({ category: 'brakes' });
    expect(workshopRecordTitle(r, t)).toBe('Mantenimiento de frenos');
  });

  it('ignores an empty notes description and falls back to the generic title', () => {
    const r = record({ category: 'parts', notes: '   ' });
    expect(workshopRecordTitle(r, t)).toBe('Registro de pieza');
  });
});
