import { describe, expect, it, jest } from '@jest/globals';

import { filterSuggestions } from '@/components/form-field';
import { listUsedMakeModels, type VehicleDatabase } from '@/features/vehicles/repository';
import {
  catalogMakesFor,
  catalogModelsFor,
  mergeSuggestions,
  normalizeForMatch,
} from '@/features/vehicles/vehicle-catalog';

describe('vehicle catalog', () => {
  it('suggests car models for a known car make', () => {
    const models = catalogModelsFor('car', 'Seat');
    expect(models).toContain('Ibiza');
    expect(models).toContain('León');
  });

  it('matches makes case- and accent-insensitively', () => {
    expect(catalogModelsFor('car', 'seat')).toEqual(catalogModelsFor('car', 'Seat'));
    expect(catalogModelsFor('car', 'citroen')).toEqual(catalogModelsFor('car', 'Citroën'));
  });

  it('splits shared makes by vehicle kind', () => {
    const car = catalogModelsFor('car', 'Honda');
    const moto = catalogModelsFor('moto', 'Honda');
    expect(car).toContain('Civic');
    expect(moto).toContain('CBR500R');
    expect(car).not.toContain('CBR500R');
    expect(moto).not.toContain('Civic');
  });

  it('returns no models for unknown makes or empty input', () => {
    expect(catalogModelsFor('car', 'DeLorean')).toEqual([]);
    expect(catalogModelsFor('car', '')).toEqual([]);
  });

  it('lists makes per kind without duplicates', () => {
    const cars = catalogMakesFor('car');
    const motos = catalogMakesFor('moto');
    expect(cars).toContain('Seat');
    expect(motos).toContain('Yamaha');
    expect(new Set(cars).size).toBe(cars.length);
    expect(new Set(motos).size).toBe(motos.length);
  });
});

describe('mergeSuggestions', () => {
  it('keeps first-seen order and drops duplicates case-insensitively', () => {
    expect(mergeSuggestions(['Seat', 'Yamaha'], ['SEAT', 'Renault'])).toEqual([
      'Seat',
      'Yamaha',
      'Renault',
    ]);
  });

  it('treats accents and whitespace as equal', () => {
    expect(mergeSuggestions(['Citroën'], [' citroen '])).toEqual(['Citroën']);
  });
});

describe('normalizeForMatch', () => {
  it('lowercases, trims and strips diacritics', () => {
    expect(normalizeForMatch('  León ')).toBe('leon');
    expect(normalizeForMatch('CITROËN')).toBe('citroen');
  });
});

describe('filterSuggestions', () => {
  const candidates = ['Seat', 'Skoda', 'Suzuki', 'Smart', 'Versys'];

  it('returns nothing for empty text', () => {
    expect(filterSuggestions(candidates, '')).toEqual([]);
    expect(filterSuggestions(candidates, '   ')).toEqual([]);
  });

  it('filters substring matches case-insensitively, prefix first', () => {
    const result = filterSuggestions(candidates, 's');
    expect(result[0]).toBe('Seat');
    expect(result).toContain('Versys'); // substring, not prefix — still suggested
    expect(result).not.toContain('Renault');
  });

  it('drops the exact match (already typed) and duplicates', () => {
    expect(filterSuggestions(['Seat', 'SEAT'], 'Seat')).toEqual([]);
    expect(filterSuggestions(['Ibiza', 'IBIZA', 'Panda'], 'i')).toEqual(['Ibiza']);
  });

  it('caps the list at 8 items', () => {
    const many = Array.from({ length: 20 }, (_, i) => `Brand ${i}`);
    expect(filterSuggestions(many, 'b')).toHaveLength(8);
  });
});

describe('listUsedMakeModels', () => {
  it('returns distinct make/model pairs from the database', () => {
    const rows = [
      { make: 'Seat', model: 'Ibiza' },
      { make: 'Yamaha', model: 'R125' },
    ];
    const db: VehicleDatabase = {
      runSync: jest.fn() as never,
      getAllSync: jest.fn(() => rows) as never,
      getFirstSync: jest.fn() as never,
    };
    expect(listUsedMakeModels(db)).toEqual(rows);
    expect(db.getAllSync).toHaveBeenCalledWith(expect.stringContaining('DISTINCT make, model'), []);
  });
});
