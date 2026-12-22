import { useEffect, useState } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MotorColors, Radii, Spacing } from '@/constants/theme';
import { setLanguagePreference, type LanguagePreference } from '@/i18n';
import { loadLanguagePreference } from '@/i18n/language-storage';

const OPTIONS: { value: LanguagePreference; labelKey: string }[] = [
  { value: 'system', labelKey: 'settings.languageSystem' },
  { value: 'en', labelKey: 'settings.languageEn' },
  { value: 'es', labelKey: 'settings.languageEs' },
];

export function LanguageSelector() {
  const { t, i18n } = useTranslation();
  const [preference, setPreference] = useState<LanguagePreference>('system');

  useEffect(() => {
    loadLanguagePreference().then(setPreference);
  }, []);

  const select = async (value: LanguagePreference) => {
    setPreference(value);
    await setLanguagePreference(value);
  };

  return (
    <ThemedView type="backgroundElement" style={styles.container}>
      <ThemedText type="smallBold" style={styles.heading}>
        {t('settings.language')}
      </ThemedText>
      {OPTIONS.map((option) => {
        const selected = option.value === preference;
        return (
          <Pressable
            key={option.value}
            onPress={() => select(option.value)}
            accessibilityRole="button"
            accessibilityState={{ selected }}
            style={[styles.option, selected && styles.optionSelected]}
          >
            <ThemedText type="default">{t(option.labelKey)}</ThemedText>
            {selected && (
              <ThemedText type="default" style={styles.check}>
                ✓
              </ThemedText>
            )}
          </Pressable>
        );
      })}
      <ThemedText type="small" themeColor="textSecondary">
        {i18n.resolvedLanguage ?? i18n.language}
      </ThemedText>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    alignSelf: 'stretch',
    borderRadius: Radii.card,
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    padding: Spacing.three,
    gap: Spacing.half,
  },
  heading: {
    marginBottom: Spacing.one,
  },
  option: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
  },
  optionSelected: {
    backgroundColor: `${MotorColors.action}1F`,
  },
  check: {
    color: MotorColors.action,
  },
});
