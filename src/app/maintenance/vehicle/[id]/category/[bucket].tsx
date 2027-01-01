import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { BottomNavBar } from '@/components/bottom-nav-bar';
import { ScreenHeader } from '@/components/screen-header';
import { PlusIcon } from '@/components/secondary-icons';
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
import { MaintenanceRecordCard } from '@/features/maintenance/maintenance-record-card';
import { OilHistoryCard, OilVehicleCard } from '@/features/maintenance/oil-category-cards';
import { BrakesHistoryCard, BrakesVehicleCard } from '@/features/maintenance/brakes-category-cards';
import { TiresHistoryCard, TiresVehicleCard } from '@/features/maintenance/tires-category-cards';
import { PartsHistoryCard, PartsVehicleCard } from '@/features/maintenance/parts-category-cards';
import {
  WorkshopHistoryCard,
  WorkshopSpendByYear,
  WorkshopSpendCard,
  WorkshopViewToggle,
  type WorkshopView,
} from '@/features/maintenance/workshop-category-cards';
import { workshopSpendBreakdown } from '@/features/maintenance/workshop-spend';
import { computeOilSchedule } from '@/features/maintenance/oil-schedule';
import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  type RecordBucket,
} from '@/features/maintenance/record-filter';
import { useMaintenanceRecords, useOilMaintenance } from '@/features/maintenance/use-maintenance';
import type { AppLanguage } from '@/i18n';
import { formatDistance } from '@/features/vehicles/units';
import { localCalendarDate } from '@/lib/format';

/**
 * Route bucket for this screen: one of the five category buckets or `all`
 * (the full chronological history, newest first).
 */
type RouteBucket = RecordBucket | 'all';

const VALID_BUCKETS: RouteBucket[] = [...MAINTENANCE_FILTERS, 'all'];

const BUCKET_ICONS: Partial<Record<RecordBucket, AppIconName>> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'partGeneric',
  workshop: 'workshop',
  inspection: 'workshop',
};

function parseBucket(param: string | undefined): RouteBucket {
  return VALID_BUCKETS.includes(param as RouteBucket) ? (param as RouteBucket) : 'all';
}

/**
 * Category-scoped maintenance history for one vehicle — drilled into from
 * the "Categorías de mantenimiento" rows. `all` renders the unfiltered
 * chronological log behind "Ver todo el historial".
 */
export default function MaintenanceCategoryScreen() {
  const { id, bucket: bucketParam } = useLocalSearchParams<{
    id: string;
    bucket?: string;
  }>();
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const { vehicle, records, loading, error, refresh } = useMaintenanceRecords(Number(id));
  const {
    config,
    lastOilRecord,
    loading: oilLoading,
    error: oilError,
    refresh: refreshOil,
  } = useOilMaintenance(vehicle?.id ?? 0);

  const today = localCalendarDate();
  const [workshopView, setWorkshopView] = useState<WorkshopView>('history');
  const schedule = vehicle
    ? computeOilSchedule({
        vehicle,
        config,
        lastOilRecord,
        currentOdometerKm: vehicle.odometerKm,
        today,
      })
    : null;

  const bucket = parseBucket(bucketParam);
  const visibleRecords = bucket === 'all' ? records : filterRecordsByCategory(records, bucket);
  const iconName: AppIconName = bucket === 'all' ? 'history' : (BUCKET_ICONS[bucket] ?? 'wrench');
  /* Live categories head with their full "Mantenimiento de…" name — the
   * bare category label ("Neumáticos") reads as a noun, not a screen. */
  const title =
    bucket === 'all'
      ? t('maintenance.historyTitle')
      : bucket === 'oil'
        ? t('maintenance.oilScheduleTitle')
        : bucket === 'brakes'
          ? t('maintenance.brakeRecordGeneric')
          : bucket === 'tires'
            ? t('maintenance.tireRecordGeneric')
            : bucket === 'parts'
              ? t('maintenance.partDetailGeneric')
              : t(`maintenance.categories.${bucket}`);

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={title}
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
              {bucket === 'oil' ? (
                <>
                  <OilVehicleCard
                    vehicle={vehicle}
                    config={config}
                    schedule={schedule}
                    loading={oilLoading}
                    error={oilError}
                    onRetry={refreshOil}
                    language={language}
                    onRegisterChange={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=oil`)
                    }
                  />
                  <OilHistoryCard
                    records={visibleRecords}
                    vehicle={vehicle}
                    language={language}
                    onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                  />
                </>
              ) : null}
              {bucket === 'brakes' ? (
                <>
                  <BrakesVehicleCard
                    vehicle={vehicle}
                    onRegister={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=brakes`)
                    }
                  />
                  <BrakesHistoryCard
                    records={visibleRecords}
                    vehicle={vehicle}
                    language={language}
                    onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                    onRegister={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=brakes`)
                    }
                  />
                </>
              ) : null}
              {bucket === 'tires' ? (
                <>
                  <TiresVehicleCard
                    vehicle={vehicle}
                    onRegister={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=tires`)
                    }
                  />
                  <TiresHistoryCard
                    records={visibleRecords}
                    vehicle={vehicle}
                    language={language}
                    onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                    onRegister={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=tires`)
                    }
                  />
                </>
              ) : null}
              {bucket === 'parts' ? (
                <>
                  <PartsVehicleCard
                    vehicle={vehicle}
                    onRegister={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=parts`)
                    }
                  />
                  <PartsHistoryCard
                    records={visibleRecords}
                    vehicle={vehicle}
                    language={language}
                    onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                    onRegister={() =>
                      router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=parts`)
                    }
                  />
                </>
              ) : null}
              {bucket === 'workshop' ? (
                <>
                  <WorkshopSpendCard
                    records={visibleRecords}
                    language={language}
                    year={Number(today.slice(0, 4))}
                  />
                  {visibleRecords.length === 0 ? (
                    <WorkshopHistoryCard
                      records={visibleRecords}
                      vehicle={vehicle}
                      language={language}
                      onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                      onRegister={() =>
                        router.push(`/maintenance/new?vehicleId=${vehicle.id}&quick=workshop`)
                      }
                    />
                  ) : (
                    <>
                      <WorkshopViewToggle view={workshopView} onChange={setWorkshopView} />
                      {workshopView === 'years' ? (
                        <WorkshopSpendByYear
                          breakdown={workshopSpendBreakdown(visibleRecords)}
                          language={language}
                          onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                        />
                      ) : (
                        <WorkshopHistoryCard
                          records={visibleRecords}
                          vehicle={vehicle}
                          language={language}
                          onOpenRecord={(recordId) => router.push(`/maintenance/${recordId}`)}
                          onRegister={() =>
                            router.push(`/maintenance/new?vehicleId=${vehicle.id}&quick=workshop`)
                          }
                        />
                      )}
                    </>
                  )}
                </>
              ) : null}
              {bucket === 'all' ? (
                <Pressable
                  onPress={() =>
                    router.push({
                      pathname: '/maintenance/new',
                      params: { vehicleId: vehicle.id },
                    })
                  }
                  accessibilityRole="button"
                  accessibilityLabel={t('maintenance.addRecord')}
                  style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                >
                  <ThemedText type="smallBold" style={styles.primaryButtonText}>
                    {t('maintenance.addRecord')}
                  </ThemedText>
                </Pressable>
              ) : null}

              {bucket === 'all' && visibleRecords.length === 0 ? (
                <View style={styles.empty}>
                  <View style={styles.emptyIconWrap}>
                    <AppIcon name={iconName} size={52} />
                  </View>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                    {t('maintenance.noRecordsInCategory')}
                  </ThemedText>
                </View>
              ) : bucket === 'all' ? (
                <View style={styles.records}>
                  {visibleRecords.map((record) => (
                    <MaintenanceRecordCard
                      key={record.id}
                      record={record}
                      vehicle={vehicle}
                      onPress={() => router.push(`/maintenance/${record.id}`)}
                    />
                  ))}
                </View>
              ) : null}
            </ScrollView>
          )}
          {vehicle !== null &&
          !loading &&
          !error &&
          (bucket === 'oil' ||
            bucket === 'brakes' ||
            bucket === 'tires' ||
            bucket === 'parts' ||
            bucket === 'workshop') ? (
            <Pressable
              onPress={() =>
                /* Taller's FAB opens the quick "Registrar trabajo" form —
                 * it carries the category chips inside and always stores
                 * serviceLocation='workshop'. */
                bucket === 'workshop'
                  ? router.push(`/maintenance/new?vehicleId=${vehicle.id}&quick=workshop`)
                  : router.push(`/maintenance/new?vehicleId=${vehicle.id}&category=${bucket}`)
              }
              accessibilityRole="button"
              accessibilityLabel={t('maintenance.addRecord')}
              style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
            >
              <PlusIcon size={28} />
            </Pressable>
          ) : null}
        </View>
        <BottomNavBar active="maintenance" />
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
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  records: {
    gap: Spacing.two,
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
});
