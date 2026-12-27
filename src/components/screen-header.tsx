import type { ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { BackButton } from '@/components/back-button';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Spacing } from '@/constants/theme';

export interface ScreenHeaderProps {
  title: string;
  onBack: () => void;
  /**
   * `compact` renders the back chevron and the title on one line — used by
   * the create/edit form headers, which carry no subtitle, leading visual or
   * actions. The default keeps the two-row composition (actions row + title
   * row) that detail headers rely on.
   */
  variant?: 'compact';
  /** Secondary line under the title (e.g. type · year · engine · fuel). */
  subtitle?: string;
  /** Right-aligned content on the subtitle line (e.g. the odometer). */
  subtitleTrailing?: ReactNode;
  /** Visual rendered before the title block (e.g. the vehicle icon). */
  leading?: ReactNode;
  /** Content rendered beside the title (e.g. the ACTIVE badge). */
  trailing?: ReactNode;
  /** Header actions on the top-right row (edit pencil, kebab menu, ...). */
  actions?: ReactNode;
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
  subtitleTrailing,
  onBack,
  leading,
  trailing,
  actions,
  children,
  variant,
}: ScreenHeaderProps) {
  if (variant === 'compact') {
    return (
      <View style={[styles.band, styles.bandCompact]}>
        <View style={styles.compactRow}>
          <BackButton onPress={onBack} />
          <ThemedText type="smallBold" style={styles.title} numberOfLines={2}>
            {title}
          </ThemedText>
        </View>
      </View>
    );
  }

  return (
    <View style={styles.band}>
      <View style={styles.topRow}>
        <BackButton onPress={onBack} />
        {actions ? <View style={styles.actions}>{actions}</View> : null}
      </View>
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
            <View style={styles.subtitleRow}>
              <ThemedText type="small" style={styles.subtitle} numberOfLines={2}>
                {subtitle}
              </ThemedText>
              {subtitleTrailing}
            </View>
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
    paddingBottom: Spacing.three,
    gap: Spacing.one,
  },
  bandCompact: {
    // Symmetric padding keeps the 44dp chevron + title optically centered.
    // Specific longhands are required — paddingVertical would lose to band's
    // paddingTop/paddingBottom regardless of style order.
    paddingTop: Spacing.two,
    paddingBottom: Spacing.two,
  },
  compactRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  topRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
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
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  title: {
    flexShrink: 1,
    color: MotorColors.onPetroleum,
    fontSize: 22,
    lineHeight: 28,
  },
  subtitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  subtitle: {
    flexShrink: 1,
    color: `${MotorColors.onPetroleum}CC`,
  },
});
