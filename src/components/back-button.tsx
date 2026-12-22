import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { MinTouchTarget, MotorColors, Spacing } from '@/constants/theme';

export interface BackButtonProps {
  onPress: () => void;
  /** Glyph color — white on the petroleum header. */
  color?: string;
}

/**
 * Linear back chevron drawn from two rotated borders — no icon dependency.
 * Used by detail/form headers that replace the Expo Router header.
 */
export function BackButton({ onPress, color = MotorColors.onPetroleum }: BackButtonProps) {
  const { t } = useTranslation();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={t('common.back')}
      hitSlop={Spacing.two}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      <View style={[styles.chevron, { borderColor: color }]} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'flex-start',
    marginLeft: -12,
  },
  pressed: {
    opacity: 0.7,
  },
  chevron: {
    width: 14,
    height: 14,
    borderLeftWidth: 2.5,
    borderBottomWidth: 2.5,
    transform: [{ rotate: '45deg' }],
  },
});
