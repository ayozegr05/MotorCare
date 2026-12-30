import { Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MotorColors, Radii, Spacing } from '@/constants/theme';
import { CURRENCIES, setCurrencyPreference, useCurrency } from '@/lib/currency';

const OPTIONS: { value: (typeof CURRENCIES)[number]; labelKey: string }[] = CURRENCIES.map(
  (value) => ({ value, labelKey: `settings.currency.${value.toLowerCase()}` }),
);

export function CurrencySelector() {
  const { t } = useTranslation();
  const currency = useCurrency();

  return (
    <ThemedView type="backgroundElement" style={styles.container}>
      <ThemedText type="smallBold" style={styles.heading}>
        {t('settings.currencyLabel')}
      </ThemedText>
      {OPTIONS.map((option) => {
        const selected = option.value === currency;
        return (
          <Pressable
            key={option.value}
            onPress={() => void setCurrencyPreference(option.value)}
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
