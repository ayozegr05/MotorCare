import { useState, type ReactNode } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { CalendarPicker } from '@/components/calendar-picker';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import type { AppLanguage } from '@/i18n';
import { isIsoDateShape, isoToLocalDate, localDateToIso } from '@/lib/date-iso';
import { formatCalendarDate } from '@/lib/format';

export { isIsoDateShape, isoToLocalDate, localDateToIso };

export interface DateFieldProps {
  label: string;
  /** Canonical `YYYY-MM-DD` value (empty string when unset). */
  value: string;
  onChange: (isoDate: string) => void;
  error?: string | null;
  /** Decorative icon next to the label (same contract as FormField). */
  icon?: ReactNode;
  /** Mint fill — the record-form visual language (matches in-place edit). */
  variant?: 'mint';
}

/**
 * Date entry for maintenance forms: a selectable field that opens the in-app
 * calendar on press, plus an explicit manual-entry mode. The visible value is
 * always localized (ES `20 dic 2025`, EN `Dec 20, 2025`); the stored value
 * stays canonical `YYYY-MM-DD` for both entry paths, so the same strict
 * validation applies. Cancelling the picker keeps the previous value.
 */
export function DateField({ label, value, onChange, error, icon, variant }: DateFieldProps) {
  const { t, i18n } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  const displayValue = isIsoDateShape(value) ? formatCalendarDate(value, language) : '';

  return (
    <View style={styles.container}>
      <View style={styles.labelRow}>
        {icon}
        <ThemedText type="smallBold" style={styles.label}>
          {label}
        </ThemedText>
      </View>
      {manual ? (
        <TextInput
          value={value}
          onChangeText={onChange}
          placeholder={t('maintenance.datePlaceholder')}
          placeholderTextColor={MotorColors.textSecondary}
          keyboardType={Platform.select({ ios: 'numbers-and-punctuation', default: 'default' })}
          maxLength={10}
          autoFocus
          accessibilityLabel={t('maintenance.dateManualLabel')}
          onBlur={() => setManual(false)}
          style={[
            styles.input,
            { borderColor: error ? MotorColors.error : MotorColors.border },
            variant === 'mint' && styles.boxMint,
          ]}
        />
      ) : (
        <Pressable
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('maintenance.datePickerLabel')}
          style={({ pressed }) => [
            styles.selector,
            { borderColor: error ? MotorColors.error : MotorColors.border },
            variant === 'mint' && styles.boxMint,
            pressed && styles.pressed,
          ]}
        >
          <ThemedText
            type="default"
            style={displayValue ? styles.selectorValue : styles.selectorPlaceholder}
          >
            {displayValue || value || t('maintenance.dateSelect')}
          </ThemedText>
          <View style={styles.selectorIcons}>
            <Pressable
              onPress={() => setManual(true)}
              accessibilityRole="button"
              accessibilityLabel={t('maintenance.dateManualLabel')}
              hitSlop={Spacing.two}
              style={({ pressed }) => [styles.iconButton, pressed && styles.pressed]}
            >
              <AppIcon name="edit" size={16} color={MotorColors.textSecondary} />
            </Pressable>
            <AppIcon name="calendar" size={20} color={MotorColors.textSecondary} />
          </View>
        </Pressable>
      )}
      <CalendarPicker
        visible={pickerOpen}
        value={value}
        onSelect={(isoDate) => {
          onChange(isoDate);
          setPickerOpen(false);
        }}
        onCancel={() => setPickerOpen(false)}
      />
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
  boxMint: {
    backgroundColor: `${MotorColors.action}14`,
  },
  selector: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
    backgroundColor: MotorColors.surface,
  },
  selectorValue: {
    color: MotorColors.text,
  },
  selectorPlaceholder: {
    color: MotorColors.textSecondary,
  },
  selectorIcons: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  iconButton: {
    minWidth: MinTouchTarget,
    minHeight: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -Spacing.two,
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
  pressed: {
    opacity: 0.65,
  },
  errorText: {
    color: MotorColors.error,
  },
});
