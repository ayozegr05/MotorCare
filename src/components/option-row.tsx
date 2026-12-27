import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';

export interface OptionRowProps<T extends string> {
  label: string;
  /**
   * Decorative icon next to the label (e.g. an approved primary AppIcon). The
   * options keep their own per-option icons; this one identifies the field.
   */
  icon?: ReactNode;
  options: { value: T; label: string; icon?: ReactNode }[];
  selected: T;
  onSelect: (value: T) => void;
  error?: string | null;
}

export function OptionRow<T extends string>({
  label,
  icon,
  options,
  selected,
  onSelect,
  error,
}: OptionRowProps<T>) {
  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        {icon}
        <ThemedText type="smallBold" style={styles.label}>
          {label}
        </ThemedText>
      </View>
      <View style={styles.options}>
        {options.map((option) => {
          const active = option.value === selected;
          return (
            <Pressable
              key={option.value}
              onPress={() => onSelect(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.option,
                active && styles.optionSelected,
                pressed && styles.pressed,
              ]}
            >
              {option.icon}
              <ThemedText
                type="smallBold"
                style={[styles.optionText, active && styles.optionTextSelected]}
              >
                {option.label}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {error ? (
        <ThemedText type="small" style={styles.errorText}>
          {error}
        </ThemedText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    gap: Spacing.two,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    color: MotorColors.text,
  },
  options: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
    justifyContent: 'center',
  },
  optionSelected: {
    borderColor: MotorColors.action,
    backgroundColor: `${MotorColors.action}1F`,
  },
  pressed: {
    opacity: 0.65,
  },
  optionText: {
    color: MotorColors.text,
  },
  optionTextSelected: {
    color: MotorColors.action,
  },
  errorText: {
    color: MotorColors.error,
  },
});
