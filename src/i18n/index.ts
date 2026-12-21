import 'intl-pluralrules';

import { getLocales } from 'expo-localization';
import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import {
  loadLanguagePreference,
  saveLanguagePreference,
  type LanguagePreference,
} from '@/i18n/language-storage';
import en from '@/i18n/locales/en.json';
import es from '@/i18n/locales/es.json';

export const SUPPORTED_LANGUAGES = ['en', 'es'] as const;
export type AppLanguage = (typeof SUPPORTED_LANGUAGES)[number];

/** Used when the device language is not one of SUPPORTED_LANGUAGES. */
export const FALLBACK_LANGUAGE: AppLanguage = 'en';

function isSupported(language: string | null | undefined): language is AppLanguage {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(language ?? '');
}

/** Language the device is currently using, clamped to supported languages. */
export function deviceLanguage(): AppLanguage {
  const code = getLocales()[0]?.languageCode;
  return isSupported(code) ? code : FALLBACK_LANGUAGE;
}

/** Resolve a persisted preference into a concrete app language. */
export function resolveLanguage(preference: LanguagePreference): AppLanguage {
  return preference === 'system' ? deviceLanguage() : preference;
}

let initPromise: Promise<void> | null = null;

/**
 * Initialize i18next exactly once.
 *
 * Resolution order: persisted preference -> device language -> fallback.
 * Awaited by the root layout before first render so there is no visible
 * language flash on startup.
 */
export function initI18n(): Promise<void> {
  initPromise ??= (async () => {
    const preference = await loadLanguagePreference();

    // eslint-disable-next-line import/no-named-as-default-member -- i18next's default export is the instance.
    await i18n.use(initReactI18next).init({
      resources: {
        en: { translation: en },
        es: { translation: es },
      },
      lng: resolveLanguage(preference),
      fallbackLng: FALLBACK_LANGUAGE,
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
      returnNull: false,
    });
  })();

  return initPromise;
}

/**
 * Persist a new preference and switch the active language.
 * Pass 'system' to return to following the device language.
 */
export async function setLanguagePreference(preference: LanguagePreference): Promise<void> {
  await saveLanguagePreference(preference);
  // eslint-disable-next-line import/no-named-as-default-member -- i18next's default export is the instance.
  await i18n.changeLanguage(resolveLanguage(preference));
}

export { i18n };
export type { LanguagePreference };
