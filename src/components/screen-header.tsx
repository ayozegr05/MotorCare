import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/back-button';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Spacing } from '@/constants/theme';

export interface ScreenHeaderProps {
  title: string;
  onBack: () => void;
  /** Secondary line under the title (e.g. type · year · engine · fuel). */
  subtitle?: string;
  /** Visual rendered before the title block (e.g. the vehicle icon). */
  leading?: ReactNode;
  /** Content rendered beside the title (e.g. the ACTIVE badge). */
  trailing?: ReactNode;
  /** Extra lines under the subtitle (e.g. the compact odometer). */
  children?: ReactNode;
}

/**
 * Petroleum header for detail and form screens — docs/DESIGN.md §3.1 and §5.
 * Replaces the Expo Router header (`headerShown: false`), so it always
 * renders an accessible, functional back button.
 */
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  leading,
  trailing,
  children,
}: ScreenHeaderProps) {
  return (
    <View style={styles.band}>
      <BackButton onPress={onBack} />
      <View style={styles.row}>
        {leading}
        <View style={styles.texts}>
          <View style={styles.titleRow}>
            <ThemedText type="smallBold" style={styles.title} numberOfLines={2}>
              {title}
            </ThemedText>
            {trailing}
          </View>
          {subtitle ? (
            <ThemedText type="small" style={styles.subtitle} numberOfLines={2}>
              {subtitle}
            </ThemedText>
          ) : null}
          {children}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  band: {
    backgroundColor: MotorColors.petroleum,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.one,
    paddingBottom: Spacing.four,
    gap: Spacing.one,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  texts: {
    flex: 1,
    gap: Spacing.half,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flexShrink: 1,
    color: MotorColors.onPetroleum,
    fontSize: 22,
    lineHeight: 28,
  },
  subtitle: {
    color: `${MotorColors.onPetroleum}CC`,
  },
});
