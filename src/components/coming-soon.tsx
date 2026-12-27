import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { MotorColors, Radii, Spacing } from '@/constants/theme';

/**
 * "Próximamente" marker for approved-but-not-yet-implemented functionality
 * (ITV, insurance, road tax, notifications, ...). Honest by design: it never
 * navigates, never shows fake controls and pairs the label with a dashed,
 * visibly-disabled chip so state is not communicated by colour alone.
 */
export function ComingSoonTag() {
  const { t } = useTranslation();

  return (
    <View
      style={styles.tag}
      accessibilityLabel={t('common.comingSoon')}
      accessibilityElementsHidden={false}
    >
      <ThemedText type="smallBold" style={styles.text}>
        {t('common.comingSoon')}
      </ThemedText>
    </View>
  );
}

const styles = StyleSheet.create({
  tag: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: MotorColors.textSecondary,
    backgroundColor: MotorColors.background,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  text: {
    color: MotorColors.textSecondary,
    fontSize: 12,
  },
});
