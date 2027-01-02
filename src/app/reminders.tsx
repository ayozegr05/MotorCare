import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { BottomNavBar } from '@/components/bottom-nav-bar';
import { ScreenHeader } from '@/components/screen-header';
import { PlusIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Shadows, Spacing } from '@/constants/theme';
import { CalendarPicker } from '@/components/calendar-picker';
import {
  ReminderNoticeModal,
  ReminderPostponeSheet,
  RemindersSummaryCard,
  ReminderVehicleGroup,
  type PostponeChoice,
} from '@/features/reminders/reminder-components';
import { getDatabase } from '@/db/database';
import { setSyncedReminderPostponed } from '@/features/maintenance/oil-intervals';
import { addCalendarDays } from '@/features/maintenance/oil-schedule';
import { reminderTitle } from '@/features/reminders/reminder-display';
import { setManualReminderPostponed } from '@/features/reminders/repository';
import type { ReminderEntry } from '@/features/reminders/types';
import { useReminders } from '@/features/reminders/use-reminders';
import type { Vehicle } from '@/features/vehicles/types';
import { useGarage } from '@/features/vehicles/use-vehicles';
import type { AppLanguage } from '@/i18n';
import { localCalendarDate } from '@/lib/format';

/**
 * Reminders tab — REAL data. Oil/levelCheck entries derive from each
 * vehicle's oil maintenance config, manual ones from the `reminders` table;
 * due states come from `computeVehicleReminders`. Postponing and the
 * notification logic land in the reminders-logic phase. `?demo=empty`
 * forces the empty state for design review.
 */
export default function RemindersScreen() {
  const { demo } = useLocalSearchParams<{ demo?: string }>();
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const { vehicles, activeVehicleIds, loading, error, refresh } = useGarage();

  const [notice, setNotice] = useState<{
    reminder: ReminderEntry;
    vehicle: Vehicle;
  } | null>(null);
  const [postponeOpen, setPostponeOpen] = useState(false);
  const [pickDateOpen, setPickDateOpen] = useState(false);
  /* Opening the maintenance detail pushes a screen ON TOP of this one — the
   * sheet must hide (a RN Modal would otherwise float over the detail), but
   * the notice itself is kept so the sheet reopens exactly as it was when
   * the user comes back. */
  const [sheetHidden, setSheetHidden] = useState(false);
  const demoEmpty = demo === 'empty';

  /* Active vehicles first; if none is marked active, every non-archived
   * vehicle participates so the screen never looks broken. */
  const listedVehicles =
    activeVehicleIds.length > 0
      ? vehicles.filter((v) => activeVehicleIds.includes(v.id))
      : vehicles.filter((v) => v.archivedAt === null);

  const { groups, refresh: refreshReminders } = useReminders(listedVehicles);

  useFocusEffect(
    useCallback(() => {
      setSheetHidden(false);
    }, []),
  );

  const totalCount = groups.reduce((sum, g) => sum + g.reminders.length, 0);
  const overdueCount = groups.reduce(
    (sum, g) => sum + g.reminders.filter((r) => r.status === 'overdue').length,
    0,
  );

  const showEmpty = demoEmpty || groups.length === 0;

  /* Postpone is REAL persistence — the snooze date writes to the reminder
   * row (manual) or the config row flags (synced kinds). Display logic only;
   * push notifications are a separate phase. */
  const persistPostpone = (until: string) => {
    if (!notice) return;
    const db = getDatabase();
    const { reminder, vehicle } = notice;
    if (reminder.kind === 'manual' && reminder.manualId) {
      setManualReminderPostponed(db, reminder.manualId, until);
    } else if (reminder.kind !== 'manual') {
      setSyncedReminderPostponed(db, vehicle.id, reminder.kind, until);
    }
    refreshReminders();
  };

  const applyPostpone = (choice: PostponeChoice) => {
    if (choice === 'date') {
      setPickDateOpen(true);
      return;
    }
    const days = choice === 'tomorrow' ? 1 : choice === 'in7days' ? 7 : 30;
    persistPostpone(addCalendarDays(localCalendarDate(), days));
    setPostponeOpen(false);
    setNotice(null);
  };

  const registerMaintenance = () => {
    const vehicleQuery = notice ? `&vehicleId=${notice.vehicle.id}` : '';
    const category = notice?.reminder.kind === 'manual' ? null : 'oil';
    const reminderQuery = notice?.reminder.manualId
      ? `&reminderId=${notice.reminder.manualId}`
      : '';
    setNotice(null);
    router.push(
      category
        ? `/maintenance/new?category=${category}${vehicleQuery}`
        : `/maintenance/new?${vehicleQuery.slice(1)}${reminderQuery}`,
    );
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('reminders.title')}
          variant="compact"
          onBack={() => router.replace('/')}
        />
        <View style={styles.content}>
          {loading ? (
            <ThemedView style={styles.centered}>
              <ActivityIndicator color={MotorColors.action} size="large" />
              <ThemedText type="small" themeColor="textSecondary">
                {t('states.loading')}
              </ThemedText>
            </ThemedView>
          ) : error ? (
            <ThemedView style={styles.centered}>
              <ThemedText type="smallBold">{t('states.errorTitle')}</ThemedText>
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={({ pressed }) => [styles.emptyCta, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.emptyCtaText}>
                  {t('common.retry')}
                </ThemedText>
              </Pressable>
            </ThemedView>
          ) : showEmpty ? (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
            >
              <View style={styles.card}>
                <View style={styles.empty}>
                  <View style={styles.emptyBadge}>
                    <AppIcon name="bell" size={40} color={MotorColors.actionDark} />
                  </View>
                  <ThemedText type="smallBold" style={styles.emptyTitle}>
                    {t('reminders.emptyTitle')}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.emptyBody}>
                    {t('reminders.emptyBody')}
                  </ThemedText>
                  <Pressable
                    onPress={() => router.push('/reminders/new')}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.emptyCta, pressed && styles.pressed]}
                  >
                    <ThemedText type="smallBold" style={styles.emptyCtaText}>
                      {t('reminders.emptyCta')}
                    </ThemedText>
                  </Pressable>
                </View>
              </View>
            </ScrollView>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.list}
              showsVerticalScrollIndicator={false}
            >
              <RemindersSummaryCard
                vehicles={groups.length}
                active={totalCount}
                overdue={overdueCount}
              />
              {groups.map((group) => (
                <ReminderVehicleGroup
                  key={group.vehicle.id}
                  vehicle={group.vehicle}
                  reminders={group.reminders}
                  language={language}
                  onOpenReminder={(reminder) => setNotice({ reminder, vehicle: group.vehicle })}
                />
              ))}
            </ScrollView>
          )}

          {!showEmpty ? (
            <Pressable
              onPress={() => router.push('/reminders/new')}
              accessibilityRole="button"
              accessibilityLabel={t('reminders.emptyCta')}
              style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
            >
              <PlusIcon size={28} />
            </Pressable>
          ) : null}
        </View>
        <BottomNavBar active="reminders" />

        <ReminderNoticeModal
          hidden={sheetHidden}
          reminder={notice?.reminder ?? null}
          vehicleName={notice ? `${notice.vehicle.make} ${notice.vehicle.model}` : ''}
          language={language}
          distanceUnit={notice?.vehicle.preferredDistanceUnit ?? 'km'}
          onOpenRecord={(recordId) => {
            setSheetHidden(true);
            router.push(`/maintenance/${recordId}`);
          }}
          onEdit={() => {
            if (!notice) return;
            const { reminder, vehicle } = notice;
            setNotice(null);
            const manualQuery = reminder.manualId ? `&manualId=${reminder.manualId}` : '';
            router.push(
              `/reminders/new?edit=1&kind=${reminder.kind}&vehicleId=${vehicle.id}${manualQuery}`,
            );
          }}
          onRegister={registerMaintenance}
          onPostpone={() => setPostponeOpen(true)}
          onClose={() => setNotice(null)}
        />
        <ReminderPostponeSheet
          visible={postponeOpen}
          title={notice ? reminderTitle(notice.reminder, t) : ''}
          vehicleName={notice ? `${notice.vehicle.make} ${notice.vehicle.model}` : ''}
          onSelect={applyPostpone}
          onClose={() => setPostponeOpen(false)}
        />
        <CalendarPicker
          visible={pickDateOpen}
          value={localCalendarDate()}
          onSelect={(date) => {
            setPickDateOpen(false);
            persistPostpone(date);
            setPostponeOpen(false);
            setNotice(null);
          }}
          onCancel={() => setPickDateOpen(false)}
        />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: MotorColors.background,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  content: {
    flex: 1,
  },
  scroll: {
    flex: 1,
  },
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: 16,
    padding: Spacing.three,
    ...Shadows.card,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  emptyBadge: {
    width: 72,
    height: 72,
    borderRadius: 16,
    backgroundColor: `${MotorColors.action}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  emptyTitle: {
    color: MotorColors.text,
    textAlign: 'center',
  },
  emptyBody: {
    textAlign: 'center',
  },
  emptyCta: {
    backgroundColor: MotorColors.action,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    minHeight: 44,
    alignSelf: 'stretch',
    marginTop: Spacing.one,
  },
  emptyCtaText: {
    color: MotorColors.surface,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    backgroundColor: 'transparent',
  },
  fab: {
    position: 'absolute',
    right: Spacing.four,
    bottom: Spacing.four,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: MotorColors.action,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
    shadowOpacity: 0.2,
    elevation: 4,
  },
  pressed: {
    opacity: 0.65,
  },
});
