import { useEffect, useMemo, useState } from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { Calendar, LocaleConfig } from 'react-native-calendars';

import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import type { AppLanguage } from '@/i18n';
import { isIsoDateShape } from '@/lib/date-iso';

export interface CalendarPickerProps {
  visible: boolean;
  /** ISO `YYYY-MM-DD` — preselected day and the month shown on open. */
  value: string;
  onSelect: (isoDate: string) => void;
  onCancel: () => void;
}

const LOCALE_TAGS: Record<AppLanguage, string> = { es: 'es-ES', en: 'en-US' };

/** Names for react-native-calendars' LocaleConfig, generated via Intl so they
 * always match the device locale conventions. */
function registerLocale(key: AppLanguage, tag: string) {
  LocaleConfig.locales[key] = {
    monthNames: Array.from({ length: 12 }, (_, m) => {
      const name = new Intl.DateTimeFormat(tag, { month: 'long' }).format(new Date(2024, m, 1));
      return name.charAt(0).toUpperCase() + name.slice(1);
    }),
    monthNamesShort: Array.from({ length: 12 }, (_, m) =>
      new Intl.DateTimeFormat(tag, { month: 'short' }).format(new Date(2024, m, 1)),
    ),
    // Sunday-first order — the `firstDay` prop shifts the columns.
    dayNames: Array.from({ length: 7 }, (_, d) => {
      const name = new Intl.DateTimeFormat(tag, { weekday: 'long' }).format(
        new Date(2024, 0, 7 + d),
      );
      return name.charAt(0).toUpperCase() + name.slice(1);
    }),
    dayNamesShort: Array.from({ length: 7 }, (_, d) =>
      new Intl.DateTimeFormat(tag, { weekday: 'narrow' })
        .format(new Date(2024, 0, 7 + d))
        .toUpperCase(),
    ),
    today: key === 'es' ? 'Hoy' : 'Today',
  };
}

registerLocale('es', LOCALE_TAGS.es);
registerLocale('en', LOCALE_TAGS.en);

/**
 * MotorCare palette for the calendar. `stylesheet.calendar.header` is the
 * library's supported way to restyle the built-in header — the key is
 * intentionally untyped upstream, so this stays an inferred object.
 */
const CALENDAR_THEME = {
  calendarBackground: MotorColors.surface,
  textSectionTitleColor: MotorColors.petroleum,
  selectedDayBackgroundColor: MotorColors.action,
  selectedDayTextColor: MotorColors.surface,
  todayTextColor: MotorColors.action,
  dayTextColor: MotorColors.text,
  textDisabledColor: MotorColors.border,
  monthTextColor: MotorColors.surface,
  arrowColor: MotorColors.surface,
  textMonthFontSize: 16,
  textMonthFontWeight: '700' as const,
  textDayFontSize: 15,
  textDayHeaderFontSize: 14,
  textDayHeaderFontWeight: '800' as const,
  'stylesheet.calendar.header': {
    header: {
      flexDirection: 'row' as const,
      justifyContent: 'space-between' as const,
      alignItems: 'center' as const,
      paddingHorizontal: 10,
      paddingVertical: 2,
      backgroundColor: MotorColors.action,
      borderRadius: Radii.medium,
    },
  },
};

/**
 * App-palette month calendar — wraps react-native-calendars inside the app's
 * modal card so the picker matches MotorCare everywhere (the native
 * DateTimePicker cannot be retinted inside Expo Go). Tap a day to select and
 * close; backdrop/back cancels.
 */
export function CalendarPicker({ visible, value, onSelect, onCancel }: CalendarPickerProps) {
  const { i18n, t } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  // Sync the calendar's global locale with the app language.
  useEffect(() => {
    LocaleConfig.defaultLocale = language;
  }, [language]);

  // Two-step selection: a day tap only marks the pending day; the confirm
  // button applies it — a mistap never changes the stored date.
  const [pending, setPending] = useState(value);
  const [wasVisible, setWasVisible] = useState(visible);
  if (visible !== wasVisible) {
    setWasVisible(visible);
    if (visible) {
      setPending(isIsoDateShape(value) ? value : '');
    }
  }

  const markedDates = useMemo(
    () =>
      isIsoDateShape(pending)
        ? {
            [pending]: {
              selected: true,
              selectedColor: MotorColors.action,
              selectedTextColor: MotorColors.surface,
            },
          }
        : {},
    [pending],
  );

  return (
    <Modal transparent visible={visible} animationType="fade" onRequestClose={onCancel}>
      <Pressable style={styles.backdrop} onPress={onCancel}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <Calendar
            key={value}
            initialDate={isIsoDateShape(pending) ? pending : undefined}
            firstDay={language === 'es' ? 1 : 0}
            enableSwipeMonths
            markedDates={markedDates}
            onDayPress={(day) => setPending(day.dateString)}
            theme={CALENDAR_THEME}
            style={styles.calendar}
          />
          <View style={styles.actions}>
            <Pressable
              onPress={onCancel}
              accessibilityRole="button"
              style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.cancelText}>
                {t('common.cancel')}
              </ThemedText>
            </Pressable>
            <Pressable
              onPress={() => pending && onSelect(pending)}
              disabled={!pending}
              accessibilityRole="button"
              style={({ pressed }) => [
                styles.confirmButton,
                pressed && styles.pressed,
                !pending && styles.confirmDisabled,
              ]}
            >
              <ThemedText type="smallBold" style={styles.confirmText}>
                {t('common.ok')}
              </ThemedText>
            </Pressable>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: `${MotorColors.petroleum}4D`,
    alignItems: 'center',
    justifyContent: 'center',
    padding: Spacing.four,
  },
  card: {
    width: 340,
    maxWidth: '100%',
    backgroundColor: MotorColors.surface,
    borderRadius: Radii.card,
    borderColor: MotorColors.border,
    borderWidth: 1,
    padding: Spacing.two,
    ...Shadows.card,
  },
  calendar: {
    borderRadius: Radii.card,
  },
  actions: {
    flexDirection: 'row',
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  confirmButton: {
    flex: 1,
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.action,
    alignItems: 'center',
    justifyContent: 'center',
  },
  confirmDisabled: {
    opacity: 0.5,
  },
  confirmText: {
    color: MotorColors.surface,
  },
  cancelButton: {
    flex: 1,
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelText: {
    color: MotorColors.petroleum,
  },
  pressed: {
    opacity: 0.65,
  },
});
