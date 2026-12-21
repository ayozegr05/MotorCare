import { describe, expect, it } from '@jest/globals';

import en from '@/i18n/locales/en.json';
import es from '@/i18n/locales/es.json';

function flattenKeys(value: unknown, prefix = ''): string[] {
  if (value === null || typeof value !== 'object') {
    return [prefix];
  }
  return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) =>
    flattenKeys(nested, prefix ? `${prefix}.${key}` : key),
  );
}

describe('translation resources', () => {
  it('has identical key sets in English and Spanish', () => {
    expect(flattenKeys(en).sort()).toEqual(flattenKeys(es).sort());
  });

  it('has no empty translation values', () => {
    for (const resources of Object.values({ en, es })) {
      for (const key of flattenKeys(resources)) {
        const segments = key.split('.');
        let node: unknown = resources;
        for (const segment of segments) {
          node = (node as Record<string, unknown>)[segment];
        }
        expect(typeof node === 'string' && node.trim().length > 0).toBeTruthy();
      }
    }
  });
});
