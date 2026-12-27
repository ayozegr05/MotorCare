import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useState } from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate } from '@/lib/format';

export interface DateFieldProps {
  label: string;
  /** Canonical `YYYY-MM-DD` value (empty string when unset). */
  value: string;
  onChange: (isoDate: string) => void;
  error?: string | null;
}

/** `YYYY-MM-DD` shape only — strict calendar validity stays in validation. */
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDateShape(value: string): boolean {
  return ISO_DATE_PATTERN.test(value.trim());
}

/**
 * Local calendar components of a stored `YYYY-MM-DD` value, with no timezone
 * reinterpretation — the day the user sees is the day that is stored.
 */
export function isoToLocalDate(isoDate: string): Date | null {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

/** Picked calendar day back to `YYYY-MM-DD` using local components. */
export function localDateToIso(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}

/**
 * Date entry for maintenance forms: a selectable field that opens the native
 * calendar on press, plus an explicit manual-entry mode. The visible value is
 * always localized (ES `20 dic 2025`, EN `Dec 20, 2025`); the stored value
 * stays canonical `YYYY-MM-DD` for both entry paths, so the same strict
 * validation applies. Cancelling the picker keeps the previous value.
 */
export function DateField({ label, value, onChange, error }: DateFieldProps) {
  const { t, i18n } = useTranslation();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [manual, setManual] = useState(false);
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  const displayValue = isIsoDateShape(value) ? formatCalendarDate(value, language) : '';
  const pickerValue = isoToLocalDate(value) ?? new Date();

  const onPickerChange = (event: DateTimePickerEvent, date?: Date) => {
    // Android: 'dismissed' means the user cancelled — keep the stored value.
    if (Platform.OS === 'android') {
      setPickerOpen(false);
      if (event.type !== 'set' || !date) return;
    }
    if (date) {
      onChange(localDateToIso(date));
    }
  };

  return (
    <View style={styles.container}>
      <ThemedText type="smallBold" style={styles.label}>
        {label}
      </ThemedText>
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
          style={[styles.input, { borderColor: error ? MotorColors.error : MotorColors.border }]}
        />
      ) : (
        <Pressable
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel={t('maintenance.datePickerLabel')}
          style={({ pressed }) => [
            styles.selector,
            { borderColor: error ? MotorColors.error : MotorColors.border },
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
      {pickerOpen ? (
        <DateTimePicker
          value={pickerValue}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          onChange={onPickerChange}
        />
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
  label: {
    color: MotorColors.text,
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
