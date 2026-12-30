import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useSyncExternalStore } from 'react';

/**
 * Global currency preference (app-level, not per record) — stored in
 * AsyncStorage like the language preference. All monetary formatting and
 * input suffixes read the same code, so a USD or GBP user sees their symbol
 * everywhere without mixing currencies inside a record list.
 */
export type CurrencyCode = 'EUR' | 'USD' | 'GBP';

export const CURRENCIES: CurrencyCode[] = ['EUR', 'USD', 'GBP'];

export const CURRENCY_SYMBOLS: Record<CurrencyCode, string> = {
  EUR: '€',
  USD: '$',
  GBP: '£',
};

const CURRENCY_KEY = '@motorcare/currency-preference';
const DEFAULT_CURRENCY: CurrencyCode = 'EUR';

let current: CurrencyCode = DEFAULT_CURRENCY;
let loadStarted = false;
const listeners = new Set<() => void>();

function emit() {
  listeners.forEach((listener) => listener());
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

async function load() {
  try {
    const raw = await AsyncStorage.getItem(CURRENCY_KEY);
    if (raw === 'EUR' || raw === 'USD' || raw === 'GBP') {
      current = raw;
    }
  } catch {
    // Unreadable storage must not block the app — keep the default.
  }
  emit();
}

/**
 * Reactive read of the currency preference — the stored value loads once on
 * first use and every `setCurrencyPreference` notifies subscribers so open
 * screens re-render with the new symbol.
 */
export function useCurrency(): CurrencyCode {
  const code = useSyncExternalStore(subscribe, () => current);
  useEffect(() => {
    if (!loadStarted) {
      loadStarted = true;
      void load();
    }
  }, []);
  return code;
}

/** Updates the preference in memory and persists it (best-effort). */
export async function setCurrencyPreference(code: CurrencyCode): Promise<void> {
  current = code;
  emit();
  try {
    await AsyncStorage.setItem(CURRENCY_KEY, code);
  } catch {
    // Persisting is best-effort; the in-memory choice still applies.
  }
}
