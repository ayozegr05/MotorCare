import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, TextInput, View, type KeyboardTypeOptions } from 'react-native';

import { ThemedText } from '@/components/themed-text';
import { MotorColors, Radii, Spacing } from '@/constants/theme';

const MAX_SUGGESTIONS = 8;

/** Case- and accent-insensitive key for matching typed text. */
function normalize(value: string): string {
  return value
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase();
}

/**
 * Filters suggestion candidates against the current input: case/accent
 * insensitive, prefix matches first, exact matches and duplicates removed.
 */
export function filterSuggestions(candidates: string[], text: string): string[] {
  const query = normalize(text);
  if (!query) return [];
  const seen = new Set<string>();
  const prefix: string[] = [];
  const rest: string[] = [];
  for (const item of candidates) {
    const key = normalize(item);
    if (!key || key === query || seen.has(key) || !key.includes(query)) continue;
    seen.add(key);
    (key.startsWith(query) ? prefix : rest).push(item);
  }
  const byAlpha = (a: string, b: string) => a.localeCompare(b);
  prefix.sort(byAlpha);
  rest.sort(byAlpha);
  return [...prefix, ...rest].slice(0, MAX_SUGGESTIONS);
}

export interface FormFieldProps {
  label: string;
  /**
   * Decorative icon next to the label (e.g. an approved primary AppIcon). The
   * field's accessible name stays the label text — the icon carries no meaning.
   */
  icon?: ReactNode;
  /** Interactive control rendered right-aligned on the label row (e.g. a unit switch). */
  labelAccessory?: ReactNode;
  value: string;
  onChangeText: (value: string) => void;
  error?: string | null;
  /**
   * Hides the visible label row — the card already names the section. The
   * label stays as the field's accessibilityLabel.
   */
  hideLabel?: boolean;
  placeholder?: string;
  keyboardType?: KeyboardTypeOptions;
  /** Selects the current text on focus so typing replaces a prefilled value. */
  selectTextOnFocus?: boolean;
  multiline?: boolean;
  maxLength?: number;
  /**
   * Optional autocomplete candidates filtered live against the input. Purely
   * a hint — the field stays free text and never auto-fills by itself.
   */
  suggestions?: string[];
}

export function FormField({
  label,
  icon,
  labelAccessory,
  value,
  onChangeText,
  error,
  hideLabel,
  placeholder,
  keyboardType,
  selectTextOnFocus,
  multiline,
  maxLength,
  suggestions,
}: FormFieldProps) {
  const [focused, setFocused] = useState(false);
  const matches = focused && !multiline ? filterSuggestions(suggestions ?? [], value) : [];

  return (
    <View style={styles.container}>
      {hideLabel ? null : (
        <View style={styles.labelRow}>
          {icon}
          <ThemedText type="smallBold" style={styles.label}>
            {label}
          </ThemedText>
          {labelAccessory ? <View style={styles.labelAccessory}>{labelAccessory}</View> : null}
        </View>
      )}
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={MotorColors.textSecondary}
        keyboardType={keyboardType}
        selectTextOnFocus={selectTextOnFocus}
        multiline={multiline}
        maxLength={maxLength}
        accessibilityLabel={label}
        onFocus={() => setFocused(true)}
        // Delayed blur: a tap on a suggestion must reach the Pressable before
        // the list unmounts (Android fires blur first).
        onBlur={() => setTimeout(() => setFocused(false), 150)}
        style={[
          styles.input,
          { borderColor: error ? MotorColors.error : MotorColors.border },
          multiline && styles.multiline,
        ]}
      />
      {matches.length > 0 ? (
        <View style={styles.suggestionBox}>
          {matches.map((item, index) => (
            <Pressable
              key={item}
              onPress={() => onChangeText(item)}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.suggestionRow,
                index > 0 && styles.suggestionDivider,
                pressed && styles.suggestionPressed,
              ]}
            >
              <ThemedText type="small">{item}</ThemedText>
            </Pressable>
          ))}
        </View>
      ) : null}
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
    gap: Spacing.one,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    color: MotorColors.text,
  },
  labelAccessory: {
    marginLeft: 'auto',
  },
  input: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    fontSize: 16,
    color: MotorColors.text,
    backgroundColor: MotorColors.surface,
  },
  multiline: {
    minHeight: 80,
    textAlignVertical: 'top',
  },
  suggestionBox: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    overflow: 'hidden',
  },
  suggestionRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  suggestionDivider: {
    borderTopWidth: 1,
    borderTopColor: MotorColors.border,
  },
  suggestionPressed: {
    backgroundColor: 'rgba(11, 143, 135, 0.12)',
  },
  errorText: {
    color: MotorColors.error,
  },
});
