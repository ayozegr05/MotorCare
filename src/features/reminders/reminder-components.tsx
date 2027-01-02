import { useEffect, useRef, useState } from 'react';
import {
  Animated,
  Modal,
  Pressable,
  StyleSheet,
  View,
  type GestureResponderEvent,
} from 'react-native';
import { useTranslation } from 'react-i18next';

const LAST_DONE_LABEL_KEYS = {
  oil: 'reminders.noticeLastDoneLabelOil',
  levelCheck: 'reminders.noticeLastDoneLabelLevelCheck',
  manual: 'reminders.noticeLastDoneLabelManual',
} as const;

import { AppIcon } from '@/components/app-icon';
import { ChevronIcon, CloseIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import {
  overdueElapsedText,
  reminderCadenceText,
  reminderMeta,
  reminderTitle,
  REMINDER_KIND_ICONS,
} from '@/features/reminders/reminder-display';
import type { ReminderEntry } from '@/features/reminders/types';
import type { DistanceUnit, Vehicle } from '@/features/vehicles/types';
import { formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate } from '@/lib/format';

/* ------------------------------------------------------------------ *
 *  Summary card — bell badge, title and the active/overdue counters.  *
 * ------------------------------------------------------------------ */

export interface RemindersSummaryCardProps {
  vehicles: number;
  active: number;
  overdue: number;
}

export function RemindersSummaryCard({ vehicles, active, overdue }: RemindersSummaryCardProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.card}>
      <View style={styles.heroRow}>
        <View style={styles.heroBadge}>
          <AppIcon name="bell" size={46} color={MotorColors.actionDark} />
        </View>
        <View style={styles.heroText}>
          <ThemedText type="smallBold" style={styles.cardHeading}>
            {t('reminders.summaryTitle')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('reminders.summaryVehicles', { count: vehicles })}
            {' · '}
            {t('reminders.summaryReminders', { count: active })}
          </ThemedText>
          {overdue > 0 ? (
            <ThemedText type="smallBold" style={styles.overdueCount}>
              {t('reminders.summaryOverdue', { count: overdue })}
            </ThemedText>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/* ------------------------------------------------------------------ *
 *  Per-vehicle group — header, "Vencidos"/"Próximos" pill sections    *
 *  and the reminder rows (every row opens the reminder sheet).        *
 * ------------------------------------------------------------------ */

export interface ReminderVehicleGroupProps {
  vehicle: Vehicle;
  /** Computed real entries — active and inactive (inactive render muted). */
  reminders: ReminderEntry[];
  language: AppLanguage;
  onOpenReminder: (reminder: ReminderEntry) => void;
}

export function ReminderVehicleGroup({
  vehicle,
  reminders,
  language,
  onOpenReminder,
}: ReminderVehicleGroupProps) {
  const { t } = useTranslation();
  const overdue = reminders.filter((r) => r.status === 'overdue');
  const upcoming = reminders.filter((r) => r.status === 'upcoming');

  return (
    <View style={styles.card}>
      <View style={styles.vehicleRow}>
        <VehicleIcon variant={vehicle.vehicleType} size={34} />
        <ThemedText type="smallBold" style={styles.vehicleName} numberOfLines={1}>
          {vehicle.make} {vehicle.model}
        </ThemedText>
        <View style={styles.vehicleKmRow}>
          <AppIcon name="odometer" size={18} color={MotorColors.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
          </ThemedText>
        </View>
      </View>

      {overdue.length > 0 ? (
        <View style={styles.section}>
          <View style={[styles.sectionLabel, styles.sectionLabelOverdue]}>
            <ThemedText type="smallBold" style={styles.sectionLabelTextOverdue}>
              {t('reminders.overdueSection')}
            </ThemedText>
          </View>
          {overdue.map((reminder) => (
            <ReminderRow
              key={reminder.key}
              reminder={reminder}
              language={language}
              distanceUnit={vehicle.preferredDistanceUnit}
              onPress={() => onOpenReminder(reminder)}
            />
          ))}
        </View>
      ) : null}

      {upcoming.length > 0 ? (
        <View style={styles.section}>
          <View style={[styles.sectionLabel, styles.sectionLabelUpcoming]}>
            <ThemedText type="smallBold" style={styles.sectionLabelTextUpcoming}>
              {t('reminders.upcomingSection')}
            </ThemedText>
          </View>
          {upcoming.map((reminder) => (
            <ReminderRow
              key={reminder.key}
              reminder={reminder}
              language={language}
              distanceUnit={vehicle.preferredDistanceUnit}
              onPress={() => onOpenReminder(reminder)}
            />
          ))}
        </View>
      ) : null}
    </View>
  );
}

function ReminderRow({
  reminder,
  language,
  distanceUnit,
  onPress,
}: {
  reminder: ReminderEntry;
  language: AppLanguage;
  distanceUnit: DistanceUnit;
  onPress: () => void;
}) {
  const { t } = useTranslation();
  const isOverdue = reminder.status === 'overdue';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.reminderRow,
        isOverdue ? styles.reminderRowOverdue : styles.reminderRowUpcoming,
        pressed && styles.pressed,
      ]}
    >
      <View style={styles.reminderBadge}>
        <AppIcon
          name={REMINDER_KIND_ICONS[reminder.kind]}
          /* The oil-can's artwork carries more air than the drop/part art
           * and reads smaller at the same size — it gets extra pixels so
           * the three kinds optically match inside the same badge. */
          size={reminder.kind === 'oil' ? 38 : 26}
          color={isOverdue ? MotorColors.error : MotorColors.actionDark}
        />
      </View>
      <View style={styles.reminderInfo}>
        <ThemedText type="smallBold" style={styles.reminderTitle} numberOfLines={2}>
          {reminderTitle(reminder, t)}
        </ThemedText>
        <ThemedText
          type="small"
          style={isOverdue ? styles.reminderMetaOverdue : undefined}
          themeColor={isOverdue ? undefined : 'textSecondary'}
          numberOfLines={1}
        >
          {reminderMeta(reminder, t, language, distanceUnit)}
        </ThemedText>
      </View>
      <ChevronIcon size={18} color={MotorColors.textSecondary} />
    </Pressable>
  );
}

/* ------------------------------------------------------------------ *
 *  Shared bottom-sheet chrome — backdrop, top handle, white card.     *
 * ------------------------------------------------------------------ */

export function ReminderSheet({
  visible,
  onClose,
  children,
}: {
  visible: boolean;
  onClose: () => void;
  children: React.ReactNode;
}) {
  /* Drag-to-dismiss — pure RN core (responder props + Animated), no extra
   * deps. The sheet only claims vertical DRAGS (never taps, so buttons and
   * rows inside keep working); past the distance/velocity threshold it
   * slides out and closes, otherwise it springs back. */
  const [translateY] = useState(() => new Animated.Value(0));
  const drag = useRef({ startX: 0, startY: 0, lastY: 0, lastT: 0, vy: 0 });

  /* Reset the offset when the sheet opens — never on close: onClose only
   * schedules a re-render, so resetting right after it snapped the sheet
   * back into view before the Modal hid (the bounce/flicker). */
  useEffect(() => {
    if (visible) {
      translateY.setValue(0);
    }
  }, [visible, translateY]);

  const springBack = () =>
    Animated.spring(translateY, { toValue: 0, useNativeDriver: false, bounciness: 5 }).start();

  const onDragStart = (e: GestureResponderEvent) => {
    const { pageX, pageY, timestamp } = e.nativeEvent;
    drag.current = { startX: pageX, startY: pageY, lastY: pageY, lastT: timestamp, vy: 0 };
    return false;
  };

  const shouldClaimDrag = (e: GestureResponderEvent) => {
    const dx = e.nativeEvent.pageX - drag.current.startX;
    const dy = e.nativeEvent.pageY - drag.current.startY;
    return dy > 6 && Math.abs(dy) > Math.abs(dx);
  };

  const onDragMove = (e: GestureResponderEvent) => {
    const { pageY, timestamp } = e.nativeEvent;
    const d = drag.current;
    if (timestamp > d.lastT) {
      d.vy = (pageY - d.lastY) / (timestamp - d.lastT);
    }
    d.lastY = pageY;
    d.lastT = timestamp;
    /* Clamp at 0 — follow the finger both ways, never above rest. */
    translateY.setValue(Math.max(0, pageY - d.startY));
  };

  const onDragRelease = () => {
    const d = drag.current;
    /* Direction wins over position: moving up on release always reopens,
     * a downward flick always closes, and a still release closes only when
     * dragged well down. */
    const movingUp = d.vy < -0.1;
    const flickDown = d.vy > 0.9;
    const farDown = d.lastY - d.startY > 120;
    if (!movingUp && (flickDown || farDown)) {
      Animated.timing(translateY, {
        toValue: 700,
        duration: 180,
        useNativeDriver: false,
      }).start(() => onClose());
    } else {
      springBack();
    }
  };

  return (
    <Modal
      visible={visible}
      transparent
      animationType="slide"
      onRequestClose={onClose}
      accessibilityViewIsModal
    >
      <Pressable style={styles.sheetBackdrop} onPress={onClose} accessibilityRole="button">
        <Animated.View
          style={[styles.sheetAnimated, { transform: [{ translateY }] }]}
          onStartShouldSetResponderCapture={onDragStart}
          onMoveShouldSetResponder={shouldClaimDrag}
          onResponderMove={onDragMove}
          onResponderRelease={onDragRelease}
          onResponderTerminate={springBack}
        >
          <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
            <View style={styles.sheetHandle} />
            {children}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

/* ------------------------------------------------------------------ *
 *  Reminder sheet — opened from every row. Overdue reminders show    *
 *  the "aviso" (red pill + Posponer); upcoming ones a teal pill with  *
 *  the due date and no Posponer. Primary: Registrar mantenimiento.    *
 * ------------------------------------------------------------------ */

export interface ReminderNoticeModalProps {
  reminder: ReminderEntry | null;
  /** Temporarily hides the sheet without losing the notice — used when a
   *  pushed screen (maintenance detail) sits on top; the sheet reopens
   *  intact when the user comes back. */
  hidden?: boolean;
  vehicleName: string;
  language: AppLanguage;
  distanceUnit: DistanceUnit;
  onOpenRecord: (recordId: number) => void;
  onEdit: () => void;
  onRegister: () => void;
  onPostpone: () => void;
  onClose: () => void;
}

export function ReminderNoticeModal({
  reminder,
  hidden = false,
  vehicleName,
  language,
  distanceUnit,
  onOpenRecord,
  onEdit,
  onRegister,
  onPostpone,
  onClose,
}: ReminderNoticeModalProps) {
  const { t } = useTranslation();
  const isOverdue = reminder?.status === 'overdue';

  /* Pill content by state — a missing baseline reads neutral, never dressed
   * as overdue or upcoming. */
  const pill = reminder
    ? reminder.postponedUntil
      ? {
          text: t('reminders.postponedMeta', {
            date: formatCalendarDate(reminder.postponedUntil, language),
          }),
          style: styles.noticeStatusPillUpcoming,
          textStyle: styles.noticeStatusTextUpcoming,
          color: MotorColors.actionDark,
        }
      : isOverdue
        ? {
            text:
              reminder.overdueElapsed != null
                ? t('reminders.overdueElapsedMeta', {
                    elapsed: overdueElapsedText(reminder.overdueElapsed, t),
                  })
                : reminder.overdueKm != null
                  ? t('reminders.overdueMetaKm', {
                      distance: formatDistance(reminder.overdueKm, distanceUnit, language),
                    })
                  : t('reminders.overdueMetaNoDays'),
            style: styles.noticeStatusPillOverdue,
            textStyle: styles.noticeStatusTextOverdue,
            color: MotorColors.error,
          }
        : reminder.baselineMissing
          ? {
              text: t('reminders.noBaseline'),
              style: styles.noticeStatusPillNeutral,
              textStyle: styles.noticeStatusTextNeutral,
              color: MotorColors.textSecondary,
            }
          : reminder.dueToday && reminder.nextDue
            ? {
                text: t('reminders.dueToday'),
                style: styles.noticeStatusPillUpcoming,
                textStyle: styles.noticeStatusTextUpcoming,
                color: MotorColors.actionDark,
              }
            : reminder.nextDue || reminder.nextDueKm != null
              ? {
                  text: t('reminders.noticeUpcoming', {
                    date: reminder.nextDue
                      ? formatCalendarDate(reminder.nextDue, language)
                      : formatDistance(reminder.nextDueKm!, distanceUnit, language),
                  }),
                  style: styles.noticeStatusPillUpcoming,
                  textStyle: styles.noticeStatusTextUpcoming,
                  color: MotorColors.actionDark,
                }
              : null
    : null;

  return (
    <ReminderSheet visible={reminder !== null && !hidden} onClose={onClose}>
      {reminder ? (
        <View style={styles.noticeBody}>
          <Pressable
            onPress={onClose}
            accessibilityRole="button"
            accessibilityLabel={t('common.close')}
            hitSlop={8}
            style={({ pressed }) => [styles.noticeCloseButton, pressed && styles.pressed]}
          >
            <CloseIcon size={22} color={MotorColors.textSecondary} />
          </Pressable>
          <View style={styles.noticeHeaderText}>
            <ThemedText type="smallBold" style={styles.noticeTitle}>
              {reminderTitle(reminder, t)}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
              {vehicleName} · {reminderCadenceText(reminder, t, distanceUnit, language)}
            </ThemedText>
          </View>

          {pill ? (
            <View style={[styles.noticeStatusPill, pill.style]}>
              <AppIcon name="calendar" size={20} color={pill.color} />
              <ThemedText type="smallBold" style={pill.textStyle}>
                {pill.text}
              </ThemedText>
            </View>
          ) : null}

          {reminder.lastDoneAt ? (
            /* One row anatomy everywhere: boxed, icon, divider, calendar +
             * odometer meta. Tappable with chevron when a REAL record exists
             * (synced kinds — their baseline IS the record); manual entries
             * show the user-entered baseline without a link, never a guess. */
            <Pressable
              onPress={
                reminder.lastRecordId ? () => onOpenRecord(reminder.lastRecordId!) : undefined
              }
              accessibilityRole={reminder.lastRecordId ? 'button' : undefined}
              disabled={!reminder.lastRecordId}
              style={({ pressed }) => [
                styles.noticeRecordRow,
                reminder.lastRecordId && pressed ? styles.pressed : undefined,
              ]}
            >
              <AppIcon
                name={REMINDER_KIND_ICONS[reminder.kind]}
                size={44}
                color={MotorColors.actionDark}
              />
              <View style={styles.noticeRecordDivider} />
              <View style={styles.noticeRecordBody}>
                <ThemedText type="smallBold">
                  {/* A started-now count is NOT a maintenance — it never
                   * reads as one. */}
                  {reminder.baselineOrigin === 'started_now'
                    ? t('reminders.noticeCountingSinceLabel')
                    : t(LAST_DONE_LABEL_KEYS[reminder.kind])}
                </ThemedText>
                <View style={styles.noticeRecordMeta}>
                  <AppIcon name="calendar" size={18} color={MotorColors.textSecondary} />
                  <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                    {formatCalendarDate(reminder.lastDoneAt, language)}
                  </ThemedText>
                  {reminder.lastDoneKm != null ? (
                    <>
                      <AppIcon name="odometer" size={18} color={MotorColors.textSecondary} />
                      <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                        {formatDistance(reminder.lastDoneKm, distanceUnit, language)}
                      </ThemedText>
                    </>
                  ) : null}
                </View>
              </View>
              {reminder.lastRecordId ? (
                <ChevronIcon size={16} color={MotorColors.textSecondary} />
              ) : null}
            </Pressable>
          ) : null}

          <Pressable
            onPress={onRegister}
            accessibilityRole="button"
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.primaryButtonText}>
              {t('maintenance.registerMaintenance')}
            </ThemedText>
          </Pressable>
          {isOverdue ? (
            <Pressable
              onPress={onPostpone}
              accessibilityRole="button"
              style={({ pressed }) => [styles.secondaryButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.secondaryButtonText}>
                {t('reminders.postpone')}
              </ThemedText>
            </Pressable>
          ) : null}
          <Pressable
            onPress={onEdit}
            accessibilityRole="button"
            style={({ pressed }) => [styles.tertiaryButton, pressed && styles.pressed]}
          >
            <AppIcon name="edit" size={20} color={MotorColors.actionDark} />
            <ThemedText type="smallBold" style={styles.tertiaryButtonText}>
              {t('reminders.editTitle')}
            </ThemedText>
          </Pressable>
        </View>
      ) : null}
    </ReminderSheet>
  );
}

/* ------------------------------------------------------------------ *
 *  Postpone sheet — the four quick-snooze options + "pick a date".     *
 * ------------------------------------------------------------------ */

export type PostponeChoice = 'tomorrow' | 'in7days' | 'in30days' | 'date';

const POSTPONE_OPTIONS: { key: PostponeChoice; icon: 'bell' | 'calendar' }[] = [
  { key: 'tomorrow', icon: 'bell' },
  { key: 'in7days', icon: 'calendar' },
  { key: 'in30days', icon: 'calendar' },
  { key: 'date', icon: 'calendar' },
];

export interface ReminderPostponeSheetProps {
  visible: boolean;
  title: string;
  vehicleName: string;
  onSelect: (choice: PostponeChoice) => void;
  onClose: () => void;
}

export function ReminderPostponeSheet({
  visible,
  title,
  vehicleName,
  onSelect,
  onClose,
}: ReminderPostponeSheetProps) {
  const { t } = useTranslation();

  return (
    <ReminderSheet visible={visible} onClose={onClose}>
      <ThemedText type="smallBold" style={styles.sheetTitle}>
        {t('reminders.postponeTitle')}
      </ThemedText>
      <ThemedText type="small" themeColor="textSecondary">
        {title} · {vehicleName}
      </ThemedText>
      <ThemedText type="small" style={styles.sheetQuestion}>
        {t('reminders.postponeQuestion')}
      </ThemedText>
      <View style={styles.sheetOptions}>
        {POSTPONE_OPTIONS.map((option) => (
          <Pressable
            key={option.key}
            onPress={() => onSelect(option.key)}
            accessibilityRole="button"
            style={({ pressed }) => [styles.sheetOption, pressed && styles.pressed]}
          >
            <AppIcon name={option.icon} size={24} color={MotorColors.actionDark} />
            <ThemedText type="smallBold" style={styles.sheetOptionText}>
              {t(`reminders.postpone_${option.key}`)}
            </ThemedText>
            <ChevronIcon size={18} color={MotorColors.textSecondary} />
          </Pressable>
        ))}
      </View>
      <Pressable
        onPress={onClose}
        accessibilityRole="button"
        style={({ pressed }) => [styles.ghostButton, pressed && styles.pressed]}
      >
        <ThemedText type="smallBold" style={styles.ghostButtonText}>
          {t('common.cancel')}
        </ThemedText>
      </Pressable>
    </ReminderSheet>
  );
}

/* ------------------------------------------------------------------ *
 *  Vehicle picker sheet — the form's "Vehículo" selector (mock list). *
 * ------------------------------------------------------------------ */

export function ReminderVehiclePickerSheet({
  visible,
  vehicles,
  selectedId,
  language,
  onSelect,
  onClose,
}: {
  visible: boolean;
  vehicles: Vehicle[];
  selectedId: number;
  language: AppLanguage;
  onSelect: (vehicle: Vehicle) => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();

  return (
    <ReminderSheet visible={visible} onClose={onClose}>
      <ThemedText type="smallBold" style={styles.sheetTitle}>
        {t('reminders.vehicleLabel')}
      </ThemedText>
      <View style={styles.sheetOptions}>
        {vehicles.map((vehicle) => {
          const selected = vehicle.id === selectedId;
          return (
            <Pressable
              key={vehicle.id}
              onPress={() => onSelect(vehicle)}
              accessibilityRole="button"
              accessibilityState={{ selected }}
              style={({ pressed }) => [
                styles.sheetOption,
                selected && styles.sheetOptionSelected,
                pressed && styles.pressed,
              ]}
            >
              <VehicleIcon variant={vehicle.vehicleType} size={30} />
              <View style={styles.vehicleOptionText}>
                <ThemedText type="smallBold" style={styles.reminderTitle} numberOfLines={1}>
                  {vehicle.make} {vehicle.model}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                  {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
                </ThemedText>
              </View>
              <ChevronIcon size={18} color={MotorColors.textSecondary} />
            </Pressable>
          );
        })}
      </View>
    </ReminderSheet>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.three,
    ...Shadows.card,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  heroBadge: {
    width: 72,
    height: 72,
    borderRadius: Radii.card,
    backgroundColor: `${MotorColors.action}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
    gap: Spacing.half,
  },
  cardHeading: {
    color: MotorColors.text,
    fontSize: 18,
  },
  overdueCount: {
    color: MotorColors.error,
  },
  vehicleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  vehicleName: {
    color: MotorColors.text,
    fontSize: 17,
  },
  section: {
    gap: Spacing.two,
  },
  sectionLabel: {
    alignSelf: 'flex-start',
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  sectionLabelOverdue: {
    backgroundColor: MotorColors.errorSurface,
  },
  sectionLabelTextOverdue: {
    color: MotorColors.error,
  },
  sectionLabelUpcoming: {
    backgroundColor: `${MotorColors.action}14`,
  },
  sectionLabelTextUpcoming: {
    color: MotorColors.actionDark,
  },
  reminderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    minHeight: MinTouchTarget,
    paddingVertical: Spacing.two,
  },
  reminderRowOverdue: {
    backgroundColor: MotorColors.errorSurface,
  },
  reminderRowUpcoming: {
    backgroundColor: `${MotorColors.action}0D`,
  },
  reminderBadge: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  reminderInfo: {
    flex: 1,
    gap: 2,
  },
  reminderTitle: {
    color: MotorColors.text,
    fontSize: 15,
  },
  reminderMetaOverdue: {
    color: MotorColors.error,
  },
  /* Notice sheet header + status. */
  noticeBody: {
    gap: Spacing.two,
  },
  noticeHeaderText: {
    alignItems: 'center',
    gap: 2,
  },
  noticeTitle: {
    color: MotorColors.text,
    fontSize: 20,
    lineHeight: 26,
    textAlign: 'center',
  },
  noticeStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    alignSelf: 'center',
    borderRadius: Radii.small,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
    marginTop: Spacing.one,
  },
  noticeStatusPillOverdue: {
    backgroundColor: MotorColors.errorSurface,
  },
  noticeStatusPillUpcoming: {
    backgroundColor: `${MotorColors.action}14`,
  },
  noticeStatusTextOverdue: {
    color: MotorColors.error,
  },
  noticeStatusTextUpcoming: {
    color: MotorColors.actionDark,
  },
  noticeStatusPillNeutral: {
    backgroundColor: `${MotorColors.textSecondary}1A`,
  },
  noticeStatusTextNeutral: {
    color: MotorColors.textSecondary,
  },
  noticeRecordRow: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'stretch',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.two + Spacing.one,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: '#E8EDF0',
    backgroundColor: MotorColors.surface,
  },
  noticeRecordDivider: {
    width: 1,
    alignSelf: 'stretch',
    backgroundColor: '#E8EDF0',
  },
  noticeCloseButton: {
    position: 'absolute',
    top: -Spacing.four + Spacing.one,
    right: -Spacing.three,
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1,
  },
  noticeRecordBody: {
    flex: 1,
    gap: 1,
  },
  noticeRecordMeta: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  primaryButton: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.action,
    marginTop: Spacing.two,
  },
  primaryButtonText: {
    color: MotorColors.surface,
  },
  secondaryButton: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}14`,
  },
  secondaryButtonText: {
    color: MotorColors.text,
  },
  /* Ghost button — sheet-level dismiss actions (Cancelar). Same shape as the
   * filled buttons but outline-only: in sheets whose OPTIONS are already
   * filled boxes, a filled cancel reads as one more option. */
  ghostButton: {
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    borderWidth: 1.5,
    borderColor: `${MotorColors.action}59`,
  },
  ghostButtonText: {
    color: MotorColors.actionDark,
  },
  tertiaryButton: {
    flexDirection: 'row',
    alignSelf: 'stretch',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    paddingHorizontal: Spacing.three,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.action,
    backgroundColor: MotorColors.surface,
  },
  tertiaryButtonText: {
    color: MotorColors.actionDark,
  },
  /* Bottom sheet. */
  sheetBackdrop: {
    flex: 1,
    backgroundColor: `${MotorColors.petroleum}4D`,
    justifyContent: 'flex-end',
  },
  sheetAnimated: {
    width: '100%',
  },
  sheet: {
    backgroundColor: MotorColors.surface,
    borderTopLeftRadius: Radii.card,
    borderTopRightRadius: Radii.card,
    paddingHorizontal: Spacing.four,
    paddingBottom: Spacing.four,
    paddingTop: Spacing.two,
    gap: Spacing.two,
  },
  sheetHandle: {
    alignSelf: 'center',
    width: 44,
    height: 5,
    borderRadius: 3,
    backgroundColor: MotorColors.textSecondary,
    marginBottom: Spacing.two,
  },
  sheetTitle: {
    color: MotorColors.text,
    fontSize: 20,
  },
  sheetQuestion: {
    color: MotorColors.text,
    marginTop: Spacing.one,
  },
  sheetOptions: {
    gap: Spacing.two,
    marginTop: Spacing.two,
  },
  sheetOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}0D`,
    paddingHorizontal: Spacing.three,
    minHeight: 52,
  },
  sheetOptionSelected: {
    borderWidth: 1,
    borderColor: MotorColors.action,
    backgroundColor: `${MotorColors.action}1F`,
  },
  sheetOptionText: {
    flex: 1,
    color: MotorColors.text,
    fontSize: 15,
  },
  vehicleOptionText: {
    flex: 1,
    gap: 2,
  },
  vehicleKmRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  pressed: {
    opacity: 0.65,
  },
});
