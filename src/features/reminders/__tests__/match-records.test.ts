import { describe, expect, it } from '@jest/globals';

import {
  bestStrongMatch,
  distinctiveTokens,
  matchRecordsForTitle,
  normalizeText,
} from '@/features/reminders/match-records';
import type { MaintenanceRecord } from '@/features/maintenance/types';

let nextId = 1;
function record(overrides: Partial<MaintenanceRecord> = {}): MaintenanceRecord {
  return {
    id: nextId++,
    vehicleId: 1,
    category: 'parts',
    oil: null,
    brakes: null,
    tires: null,
    parts: null,
    performedAt: '2026-01-15',
    odometerKm: 265865,
    cost: null,
    provider: null,
    atWorkshop: null,
    serviceLocation: 'unknown',
    notes: null,
    createdAt: '2026-01-15T00:00:00.000Z',
    updatedAt: '2026-01-15T00:00:00.000Z',
    ...overrides,
  } as MaintenanceRecord;
}

function partsRecord(
  components: string[],
  performedAt = '2026-01-15',
  notes: string | null = null,
) {
  return record({
    parts: { works: ['change'], components, tireBrand: null } as never,
    performedAt,
    notes,
  });
}

describe('normalizeText', () => {
  it('strips accents, case and punctuation', () => {
    expect(normalizeText('Correa de Distribución!')).toBe('correa de distribucion');
    expect(normalizeText('BUJÍAS')).toBe('bujias');
  });
});

describe('distinctiveTokens', () => {
  it('stems plurals and drops connector/generic words', () => {
    expect([...distinctiveTokens('Cambio de cables')]).toEqual(['cable']);
    expect([...distinctiveTokens('correa de distribución')]).toEqual(['distribucion']);
  });

  it('a generic-only title has no distinctive core', () => {
    expect(distinctiveTokens('correa').size).toBe(0);
    expect(distinctiveTokens('cambio de piezas').size).toBe(0);
  });
});

describe('matchRecordsForTitle — strong matches', () => {
  it('exact: "correa de distribución" matches its maintenance record', () => {
    const belt = partsRecord(['correa de distribución']);
    const matches = matchRecordsForTitle('correa de distribución', [belt]);
    expect(matches[0]?.strength).toBe('strong');
    expect(matches[0]?.record.id).toBe(belt.id);
  });

  it('ignores case and accents both ways', () => {
    const belt = partsRecord(['Correa de Distribución']);
    expect(bestStrongMatch('CORREA DE DISTRIBUCION', [belt])?.id).toBe(belt.id);
    const plugs = partsRecord(['sparkPlugs']);
    expect(bestStrongMatch('BUJÍAS', [plugs])?.id).toBe(plugs.id);
  });

  it('picks the MOST RECENT strong match', () => {
    const older = partsRecord(['battery'], '2024-05-10');
    const newer = partsRecord(['battery'], '2026-01-15');
    expect(bestStrongMatch('batería', [older, newer])?.id).toBe(newer.id);
    expect(bestStrongMatch('batería', [newer, older])?.id).toBe(newer.id);
  });

  it('matches the semantic family: distribución / kit de distribución', () => {
    const belt = partsRecord(['kit de distribución']);
    expect(bestStrongMatch('distribución', [belt])?.id).toBe(belt.id);
    expect(bestStrongMatch('correa de distribución', [belt])?.id).toBe(belt.id);
  });

  it('catalog components match in both languages', () => {
    expect(bestStrongMatch('batería', [partsRecord(['battery'])])).not.toBeNull();
    expect(bestStrongMatch('battery', [partsRecord(['battery'])])).not.toBeNull();
    expect(bestStrongMatch('spark plugs', [partsRecord(['sparkPlugs'])])).not.toBeNull();
    expect(bestStrongMatch('bujías', [partsRecord(['sparkPlugs'])])).not.toBeNull();
    expect(bestStrongMatch('bobina', [partsRecord(['coil'])])).not.toBeNull();
    expect(bestStrongMatch('coil', [partsRecord(['coil'])])).not.toBeNull();
    expect(bestStrongMatch('delco', [partsRecord(['distributor'])])).not.toBeNull();
  });

  it('free-text cables de bujía matches the cables reminder', () => {
    const cables = partsRecord(['cables de bujía']);
    expect(bestStrongMatch('cables de bujía', [cables])?.id).toBe(cables.id);
  });

  it('coolant family: refrigerante / anticongelante / coolant', () => {
    const coolant = partsRecord(['líquido refrigerante']);
    expect(bestStrongMatch('refrigerante', [coolant])?.id).toBe(coolant.id);
    expect(bestStrongMatch('anticongelante', [coolant])?.id).toBe(coolant.id);
  });

  it('valvulina matches', () => {
    const valvulina = partsRecord(['valvulina']);
    expect(bestStrongMatch('valvulina', [valvulina])?.id).toBe(valvulina.id);
  });

  it('matches through the notes too', () => {
    const belt = partsRecord(
      ['parte desconocida'],
      '2026-01-15',
      'se cambió la correa de distribución completa',
    );
    expect(bestStrongMatch('correa de distribución', [belt])?.id).toBe(belt.id);
  });
});

describe('matchRecordsForTitle — dangerous matches are impossible', () => {
  it('correa de distribución NEVER matches correa auxiliar', () => {
    const auxiliar = partsRecord(['correa auxiliar']);
    expect(matchRecordsForTitle('correa de distribución', [auxiliar])).toHaveLength(0);
    expect(bestStrongMatch('correa de distribución', [auxiliar])).toBeNull();
  });

  it('a generic-only query matches nothing', () => {
    expect(matchRecordsForTitle('correa', [partsRecord(['correa auxiliar'])])).toHaveLength(0);
    expect(matchRecordsForTitle('', [partsRecord(['battery'])])).toHaveLength(0);
  });

  it('no match when tokens differ', () => {
    expect(matchRecordsForTitle('embrague', [partsRecord(['battery'])])).toHaveLength(0);
  });
});

describe('matchRecordsForTitle — strength and ordering', () => {
  it('extra component families never degrade a full-coverage match', () => {
    /* "Cambio de bobina, bujías y aleta" changed the plugs ALONGSIDE other
     * parts — the part was still changed, so the match stays strong. */
    const multi = record({
      parts: { works: ['change'], components: ['coil', 'sparkPlugs'], tireBrand: null } as never,
    });
    const matches = matchRecordsForTitle('bujías', [multi]);
    expect(matches[0]?.strength).toBe('strong');
    expect(bestStrongMatch('bujías', [multi])?.id).toBe(multi.id);
  });

  it('partial coverage stays weak and never auto-selects', () => {
    /* The query spans two families and the record covers only one — a fair
     * suggestion, never an automatic pick. */
    const plugs = partsRecord(['sparkPlugs']);
    const matches = matchRecordsForTitle('bujías y cables', [plugs]);
    expect(matches[0]?.strength).toBe('weak');
    expect(bestStrongMatch('bujías y cables', [plugs])).toBeNull();
  });

  it('recency dominates ordering — a newer weak match ranks above an older strong one', () => {
    const strongOlder = partsRecord(['sparkPlugs', 'cable'], '2026-01-15');
    const weakNewer = partsRecord(['sparkPlugs'], '2027-06-15');
    const matches = matchRecordsForTitle('bujías y cables', [strongOlder, weakNewer]);
    expect(matches[0]?.record.id).toBe(weakNewer.id);
    expect(matches[1]?.record.id).toBe(strongOlder.id);
  });
});
