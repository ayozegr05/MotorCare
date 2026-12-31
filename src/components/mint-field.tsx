import type { ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Radii, Spacing } from '@/constants/theme';

/**
 * In-place record-editing field language — shared by the record detail's edit
 * mode and the maintenance form so both read identically: bold dark-teal icon,
 * bold label and a mint value box, all on one line.
 */
export function MintFieldRow({
  icon,
  iconSize = 28,
  label,
  children,
}: {
  icon: AppIconName;
  iconSize?: number;
  /** Rendered verbatim — callers append ':' when the row style needs it. */
  label: string;
  children: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <AppIcon name={icon} size={iconSize} color={MotorColors.actionDark} />
      <ThemedText type="default" style={styles.label}>
        {label}
      </ThemedText>
      {children}
    </View>
  );
}

/** Mint box with a right-aligned input and an optional `│ unit` suffix. */
export function MintValueInput({
  value,
  onChangeText,
  keyboardType,
  selectTextOnFocus,
  unit,
  placeholder,
  accessibilityLabel,
  onFocus,
  onBlur,
}: {
  value: string;
  onChangeText: (value: string) => void;
  keyboardType?: KeyboardTypeOptions;
  selectTextOnFocus?: boolean;
  unit?: string;
  placeholder?: string;
  accessibilityLabel?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  return (
    <View style={styles.inputWrap}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        keyboardType={keyboardType}
        selectTextOnFocus={selectTextOnFocus}
        placeholder={placeholder}
        placeholderTextColor={MotorColors.textSecondary}
        accessibilityLabel={accessibilityLabel}
        onFocus={onFocus}
        onBlur={onBlur}
        style={styles.input}
      />
      {unit ? (
        <>
          <View style={styles.unitDivider} />
          <ThemedText type="default" style={styles.unitSuffix}>
            {unit}
          </ThemedText>
        </>
      ) : null}
    </View>
  );
}

/** Standalone left-aligned mint input — full-width box with no label row
 *  (e.g. the "Otra pieza…" free-text under the parts chips). */
export function MintStandaloneInput({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
  onFocus,
  onBlur,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
  onFocus?: () => void;
  onBlur?: () => void;
}) {
  return (
    <View style={styles.inputWrap}>
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={MotorColors.textSecondary}
        accessibilityLabel={accessibilityLabel}
        onFocus={onFocus}
        onBlur={onBlur}
        style={[styles.input, styles.inputLeft]}
      />
    </View>
  );
}

/** Mint box that reads like a value but opens a picker on press (e.g. date). */
export function MintValueButton({
  text,
  onPress,
  accessibilityLabel,
  muted,
}: {
  text: string;
  onPress: () => void;
  accessibilityLabel?: string;
  /** Renders the text as a placeholder (secondary, normal weight). */
  muted?: boolean;
}) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={styles.valueButton}
    >
      <ThemedText
        type="default"
        style={[styles.valueText, muted && styles.valueTextMuted]}
        numberOfLines={1}
      >
        {text}
      </ThemedText>
    </Pressable>
  );
}

/** Mint multiline box for free text (notes). */
export function MintTextArea({
  value,
  onChangeText,
  placeholder,
  accessibilityLabel,
}: {
  value: string;
  onChangeText: (value: string) => void;
  placeholder?: string;
  accessibilityLabel?: string;
}) {
  return (
    <TextInput
      value={value}
      onChangeText={onChangeText}
      placeholder={placeholder}
      placeholderTextColor={MotorColors.textSecondary}
      accessibilityLabel={accessibilityLabel}
      multiline
      style={styles.textArea}
    />
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: 32,
  },
  label: {
    color: MotorColors.text,
    fontWeight: 700,
  },
  inputWrap: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderWidth: 1,
    borderColor: MotorColors.border,
    borderRadius: Radii.small,
    backgroundColor: `${MotorColors.action}14`,
  },
  input: {
    flex: 1,
    color: MotorColors.text,
    fontSize: 16,
    fontWeight: 700,
    textAlign: 'right',
    paddingVertical: 0,
  },
  inputLeft: {
    textAlign: 'left',
    fontWeight: 400,
  },
  unitSuffix: {
    color: MotorColors.textSecondary,
    fontWeight: 700,
  },
  unitDivider: {
    width: 2,
    alignSelf: 'stretch',
    marginVertical: 4,
    marginHorizontal: Spacing.one,
    backgroundColor: MotorColors.divider,
    borderRadius: 1,
  },
  valueButton: {
    flex: 1,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderWidth: 1,
    borderColor: MotorColors.border,
    borderRadius: Radii.small,
    backgroundColor: `${MotorColors.action}14`,
  },
  valueText: {
    color: MotorColors.text,
    fontWeight: 700,
    textAlign: 'right',
  },
  valueTextMuted: {
    color: MotorColors.textSecondary,
    fontWeight: 400,
  },
  textArea: {
    borderWidth: 1,
    borderColor: MotorColors.border,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.two,
    fontSize: 16,
    color: MotorColors.text,
    backgroundColor: `${MotorColors.action}14`,
    minHeight: 72,
    textAlignVertical: 'top',
  },
});
