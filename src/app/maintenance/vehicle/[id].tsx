import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { BottomNavBar } from '@/components/bottom-nav-bar';
import { DotsIcon } from '@/components/nav-icons';
import { ScreenHeader } from '@/components/screen-header';
import { ChevronIcon, PlusIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import {
  MaxContentWidth,
  MinTouchTarget,
  MotorColors,
  Radii,
  Shadows,
  Spacing,
} from '@/constants/theme';
import { OilScheduleCard } from '@/features/maintenance/oil-schedule-card';
import { computeOilSchedule } from '@/features/maintenance/oil-schedule';
import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  type RecordBucket,
} from '@/features/maintenance/record-filter';
import { useMaintenanceRecords, useOilMaintenance } from '@/features/maintenance/use-maintenance';
import { formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate, localCalendarDate } from '@/lib/format';

const BUCKET_ICONS: Partial<
  Record<RecordBucket, 'oil' | 'brakes' | 'tires' | 'partGeneric' | 'workshop'>
> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'partGeneric',
  workshop: 'workshop',
  inspection: 'workshop',
};

export default function VehicleMaintenanceScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { t, i18n } = useTranslation();
  const { vehicle, records, loading, error, refresh } = useMaintenanceRecords(Number(id));
  const {
    config,
    lastOilRecord,
    loading: oilLoading,
    error: oilError,
    refresh: refreshOil,
  } = useOilMaintenance(vehicle?.id ?? 0);
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  const today = localCalendarDate();
  const schedule = vehicle
    ? computeOilSchedule({
        vehicle,
        config,
        lastOilRecord,
        currentOdometerKm: vehicle.odometerKm,
        today,
      })
    : null;

  const [menuOpen, setMenuOpen] = useState(false);

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('maintenance.title')}
          variant="compact"
          subtitle={vehicle ? `${vehicle.make} ${vehicle.model} ·` : undefined}
          subtitleTrailing={
            vehicle ? (
              <>
                <AppIcon name="odometer" size={18} color={`${MotorColors.onPetroleum}CC`} />
                <ThemedText type="small" style={styles.subtitleKm} numberOfLines={1}>
                  {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
                </ThemedText>
              </>
            ) : undefined
          }
          onBack={router.back}
          actions={
            vehicle ? (
              <Pressable
                onPress={() => setMenuOpen(true)}
                accessibilityRole="button"
                accessibilityLabel={t('common.menu')}
                style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
              >
                <DotsIcon direction="vertical" size={20} color={MotorColors.onPetroleum} />
              </Pressable>
            ) : undefined
          }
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
              <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                {t('maintenance.loadError')}
              </ThemedText>
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('common.retry')}
                </ThemedText>
              </Pressable>
            </ThemedView>
          ) : vehicle === null ? (
            <ThemedView style={styles.centered}>
              <View style={styles.emptyIconWrap}>
                <VehicleIcon variant="car" size={52} />
              </View>
              <ThemedText type="default" style={styles.emptyTitle}>
                {t('maintenance.noActiveTitle')}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                {t('maintenance.noActiveBody')}
              </ThemedText>
              <Pressable
                onPress={() => router.replace('/')}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('maintenance.goToGarage')}
                </ThemedText>
              </Pressable>
            </ThemedView>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
            >
              <OilScheduleCard
                vehicle={vehicle}
                schedule={schedule}
                loading={oilLoading}
                error={oilError}
                onRetry={refreshOil}
                language={language}
                config={config}
                variant="featured"
                today={today}
                nextKmLabelKey="maintenance.nextChangeAtKm"
                footer={
                  <Pressable
                    onPress={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=oil`)
                    }
                    accessibilityRole="button"
                    accessibilityLabel={t('maintenance.registerChange')}
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <ThemedText type="smallBold" style={styles.primaryButtonText}>
                      {t('maintenance.registerChange')}
                    </ThemedText>
                  </Pressable>
                }
              />

              <View style={styles.historyCard}>
                <View style={styles.historyTitleRow}>
                  <AppIcon name="list" size={32} color={MotorColors.petroleum} />
                  <ThemedText type="smallBold" style={styles.historyTitle}>
                    {t('maintenance.categoriesTitle')}
                  </ThemedText>
                </View>

                <View style={styles.categoryRows}>
                  {MAINTENANCE_FILTERS.map((bucket, index) => {
                    const bucketRecords = filterRecordsByCategory(records, bucket);
                    const lastRecord = bucketRecords[0];
                    return (
                      <View key={bucket}>
                        {index > 0 ? <View style={styles.rowDivider} /> : null}
                        <Pressable
                          onPress={() =>
                            router.push(`/maintenance/vehicle/${vehicle.id}/category/${bucket}`)
                          }
                          accessibilityRole="button"
                          accessibilityLabel={t(`maintenance.categories.${bucket}`)}
                          style={({ pressed }) => [styles.categoryRow, pressed && styles.pressed]}
                        >
                          <View style={styles.categoryIconBadge}>
                            {/* Oil keeps its amber accent; the rest stay petroleum. */}
                            <AppIcon
                              name={BUCKET_ICONS[bucket]!}
                              size={bucket === 'oil' ? 58 : 48}
                              color={bucket === 'oil' ? MotorColors.warning : MotorColors.petroleum}
                            />
                          </View>
                          <View style={styles.categoryTexts}>
                            <ThemedText type="default" style={styles.categoryName}>
                              {t(`maintenance.categories.${bucket}`)}
                            </ThemedText>
                            {bucketRecords.length === 0 ? (
                              <ThemedText type="small" themeColor="textSecondary">
                                {t('maintenance.recordsEmpty')}
                              </ThemedText>
                            ) : lastRecord ? (
                              <>
                                <ThemedText type="smallBold" style={styles.lastLabel}>
                                  {t(
                                    bucket === 'oil'
                                      ? 'maintenance.lastChange'
                                      : 'maintenance.lastEntry',
                                  )}
                                </ThemedText>
                                <View style={styles.lastMetaRow}>
                                  <AppIcon
                                    name="calendar"
                                    size={20}
                                    color={MotorColors.textSecondary}
                                  />
                                  <ThemedText
                                    type="small"
                                    themeColor="textSecondary"
                                    numberOfLines={1}
                                  >
                                    {formatCalendarDate(lastRecord.performedAt, language)}
                                  </ThemedText>
                                  {lastRecord.odometerKm !== null ? (
                                    <>
                                      <View style={styles.lastMetaDivider} />
                                      <AppIcon
                                        name="odometer"
                                        size={20}
                                        color={MotorColors.textSecondary}
                                      />
                                      <ThemedText
                                        type="small"
                                        themeColor="textSecondary"
                                        numberOfLines={1}
                                        style={styles.lastMetaKm}
                                      >
                                        {formatDistance(
                                          lastRecord.odometerKm,
                                          vehicle.preferredDistanceUnit,
                                          language,
                                        )}
                                      </ThemedText>
                                    </>
                                  ) : null}
                                </View>
                              </>
                            ) : null}
                          </View>
                          <ChevronIcon size={20} color={MotorColors.textSecondary} />
                        </Pressable>
                      </View>
                    );
                  })}
                </View>

                <Pressable
                  onPress={() => router.push(`/maintenance/vehicle/${vehicle.id}/category/all`)}
                  accessibilityRole="button"
                  accessibilityLabel={t('maintenance.viewFullHistory')}
                  style={({ pressed }) => [styles.fullHistoryLink, pressed && styles.pressed]}
                >
                  <AppIcon name="history" size={18} color={MotorColors.action} />
                  <ThemedText type="smallBold" style={styles.fullHistoryText}>
                    {t('maintenance.viewFullHistory')}
                  </ThemedText>
                  <ChevronIcon size={18} color={MotorColors.action} />
                </Pressable>
              </View>
            </ScrollView>
          )}
          {vehicle !== null && !loading && !error ? (
            <Pressable
              onPress={() => router.push(`/maintenance/new?vehicleId=${vehicle.id}`)}
              accessibilityRole="button"
              accessibilityLabel={t('maintenance.addRecord')}
              style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
            >
              <PlusIcon size={28} />
            </Pressable>
          ) : null}
        </View>
        <BottomNavBar active="maintenance" />
        {/* Vehicle menu — styled dropdown like the garage app menu. */}
        <Modal
          visible={menuOpen}
          transparent
          animationType="fade"
          onRequestClose={() => setMenuOpen(false)}
        >
          <Pressable
            style={styles.menuBackdrop}
            onPress={() => setMenuOpen(false)}
            accessibilityRole="button"
            accessibilityLabel={t('common.cancel')}
          >
            <View style={styles.menuCard}>
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  router.push(`/vehicle/${vehicle?.id}`);
                }}
                accessibilityRole="button"
                accessibilityLabel={t('maintenance.viewVehicle')}
                style={({ pressed }) => [
                  styles.menuRow,
                  styles.menuDivider,
                  pressed && styles.menuRowPressed,
                ]}
              >
                <AppIcon name="eye" size={22} color={MotorColors.action} />
                <ThemedText type="smallBold" style={styles.menuLabel} numberOfLines={1}>
                  {t('maintenance.viewVehicle')}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={() => {
                  setMenuOpen(false);
                  router.replace('/maintenance');
                }}
                accessibilityRole="button"
                accessibilityLabel={t('maintenance.changeVehicle')}
                style={({ pressed }) => [styles.menuRow, pressed && styles.menuRowPressed]}
              >
                <AppIcon name="swap" size={22} color={MotorColors.action} />
                <ThemedText type="smallBold" style={styles.menuLabel} numberOfLines={1}>
                  {t('maintenance.changeVehicle')}
                </ThemedText>
              </Pressable>
            </View>
          </Pressable>
        </Modal>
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    backgroundColor: 'transparent',
  },
  centeredText: {
    textAlign: 'center',
  },
  primaryButton: {
    backgroundColor: MotorColors.action,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    minHeight: MinTouchTarget,
  },
  primaryButtonText: {
    color: MotorColors.surface,
  },
  pressed: {
    opacity: 0.65,
  },
  subtitleKm: {
    color: `${MotorColors.onPetroleum}CC`,
  },
  menuBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(10, 25, 47, 0.35)',
  },
  menuCard: {
    position: 'absolute',
    top: 56,
    right: Spacing.three,
    backgroundColor: MotorColors.surface,
    borderRadius: Radii.card,
    borderWidth: 1,
    borderColor: MotorColors.border,
    minWidth: 232,
    overflow: 'hidden',
    ...Shadows.card,
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
  },
  menuDivider: {
    borderBottomWidth: 1,
    borderBottomColor: MotorColors.border,
  },
  menuLabel: {
    flex: 1,
    color: MotorColors.text,
  },
  menuRowPressed: {
    backgroundColor: 'rgba(11, 143, 135, 0.12)',
  },
  headerButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  historyCard: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.three,
    ...Shadows.card,
  },
  historyTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  // Same 20px as the "Próximo mantenimiento" heading — equal card titles.
  historyTitle: {
    color: MotorColors.text,
    fontSize: 20,
  },
  categoryRows: {
    gap: Spacing.one,
  },
  rowDivider: {
    height: 1,
    backgroundColor: MotorColors.border,
    marginVertical: Spacing.one,
  },
  categoryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MinTouchTarget,
    paddingVertical: Spacing.two,
  },
  categoryIconBadge: {
    width: 64,
    height: 64,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  categoryTexts: {
    flex: 1,
    gap: Spacing.half,
  },
  categoryName: {
    fontWeight: 700,
    color: MotorColors.text,
  },
  lastLabel: {
    color: MotorColors.textSecondary,
  },
  lastMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.half,
  },
  lastMetaKm: {
    flexShrink: 1,
  },
  lastMetaDivider: {
    width: 1,
    height: 12,
    backgroundColor: MotorColors.border,
    marginHorizontal: Spacing.half,
  },
  fullHistoryLink: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    borderTopWidth: 1,
    borderTopColor: MotorColors.border,
    paddingTop: Spacing.two,
  },
  fullHistoryText: {
    color: MotorColors.action,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.four,
    paddingHorizontal: Spacing.four,
  },
  emptyIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: `${MotorColors.petroleum}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  emptyTitle: {
    fontWeight: 700,
    color: MotorColors.text,
    textAlign: 'center',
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
});
