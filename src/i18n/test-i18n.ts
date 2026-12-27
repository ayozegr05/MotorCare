import i18n from 'i18next';
import { initReactI18next } from 'react-i18next';

import en from './locales/en.json';
import es from './locales/es.json';

/**
 * Initializes the shared i18next instance for component tests rendered with
 * react-test-renderer. Components read translations from this singleton via
 * useTranslation, so tests must point it at the real locale resources.
 */
export async function initTestI18n(lng: 'en' | 'es' = 'es'): Promise<void> {
  if (!i18n.isInitialized) {
    // eslint-disable-next-line import/no-named-as-default-member
    await i18n.use(initReactI18next).init({
      resources: { en: { translation: en }, es: { translation: es } },
      lng,
      fallbackLng: 'en',
      interpolation: { escapeValue: false },
      react: { useSuspense: false },
    });
  }
  // eslint-disable-next-line import/no-named-as-default-member
  await i18n.changeLanguage(lng);
}
