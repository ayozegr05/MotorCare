import AsyncStorage from '@react-native-async-storage/async-storage';
import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';

import { i18n, initI18n, deviceLanguage, resolveLanguage, setLanguagePreference } from '@/i18n';
import { loadLanguagePreference, saveLanguagePreference } from '@/i18n/language-storage';

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- official jest mock entry point
  require('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-localization', () => ({
  getLocales: () => mockDeviceLocales,
}));

// Mutated per test; read lazily by the mocked getLocales at call time, so it
// only needs to be initialized before the first call, not before the factory.
let mockDeviceLocales = [{ languageCode: 'es', languageTag: 'es-ES' }];

const mockedGetItem = jest.mocked(AsyncStorage.getItem);
const mockedSetItem = jest.mocked(AsyncStorage.setItem);

beforeEach(async () => {
  await AsyncStorage.clear();
  mockDeviceLocales = [{ languageCode: 'es', languageTag: 'es-ES' }];
});

describe('loadLanguagePreference', () => {
  it.each(['en', 'es', 'system'] as const)('returns stored preference "%s"', async (value) => {
    await AsyncStorage.setItem('@motorcare/language-preference', value);
    await expect(loadLanguagePreference()).resolves.toBe(value);
  });

  it('returns "system" when nothing is stored', async () => {
    await expect(loadLanguagePreference()).resolves.toBe('system');
  });

  it.each(['fr', 'english', ''])(
    'returns "system" for invalid stored value "%s"',
    async (value) => {
      await AsyncStorage.setItem('@motorcare/language-preference', value);
      await expect(loadLanguagePreference()).resolves.toBe('system');
    },
  );

  it('returns "system" when reading storage fails', async () => {
    mockedGetItem.mockRejectedValueOnce(new Error('read failure'));
    await expect(loadLanguagePreference()).resolves.toBe('system');
  });
});

describe('saveLanguagePreference', () => {
  it('persists the preference', async () => {
    await saveLanguagePreference('es');
    await expect(AsyncStorage.getItem('@motorcare/language-preference')).resolves.toBe('es');
  });

  it('does not throw when writing storage fails', async () => {
    mockedSetItem.mockRejectedValueOnce(new Error('write failure'));
    await expect(saveLanguagePreference('en')).resolves.toBeUndefined();
  });
});

describe('language resolution', () => {
  it('maps explicit preferences to themselves', () => {
    expect(resolveLanguage('en')).toBe('en');
    expect(resolveLanguage('es')).toBe('es');
  });

  it('maps "system" to the device language', () => {
    expect(resolveLanguage('system')).toBe('es');
  });

  it('falls back to English for an unsupported device language', () => {
    mockDeviceLocales = [{ languageCode: 'fr', languageTag: 'fr-FR' }];
    expect(deviceLanguage()).toBe('en');
  });
});

describe('setLanguagePreference', () => {
  beforeAll(async () => {
    await AsyncStorage.clear();
    await initI18n();
  });

  it('switches to an explicit language and persists it', async () => {
    await setLanguagePreference('en');
    expect(i18n.language).toBe('en');
    await expect(AsyncStorage.getItem('@motorcare/language-preference')).resolves.toBe('en');
  });

  it('switches back to the device language on "system"', async () => {
    await setLanguagePreference('system');
    expect(i18n.language).toBe('es');
    await expect(AsyncStorage.getItem('@motorcare/language-preference')).resolves.toBe('system');
  });
});
