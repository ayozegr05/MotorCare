import AsyncStorage from '@react-native-async-storage/async-storage';

const LANGUAGE_KEY = '@motorcare/language-preference';

/**
 * Persisted language preference.
 * - 'system' (or missing value): follow the device language.
 * - 'en' | 'es': explicit user choice.
 */
export type LanguagePreference = 'system' | 'en' | 'es';

export async function loadLanguagePreference(): Promise<LanguagePreference> {
  try {
    const value = await AsyncStorage.getItem(LANGUAGE_KEY);
    if (value === 'en' || value === 'es' || value === 'system') {
      return value;
    }
  } catch {
    // Fall through: unreadable storage must not block app start.
  }
  return 'system';
}

export async function saveLanguagePreference(preference: LanguagePreference): Promise<void> {
  try {
    await AsyncStorage.setItem(LANGUAGE_KEY, preference);
  } catch {
    // Persisting the preference is best-effort; the in-memory choice still applies.
  }
}
