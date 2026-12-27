import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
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
import { OilScheduleCard } from '@/features/maintenance/oil-schedule-card';
import { computeOilSchedule } from '@/features/maintenance/oil-schedule';
import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  type CategoryFilter,
  type RecordBucket,
} from '@/features/maintenance/record-filter';
import { useMaintenanceRecords, useOilMaintenance } from '@/features/maintenance/use-maintenance';
import type { AppLanguage } from '@/i18n';
import { localCalendarDate } from '@/lib/format';

const BUCKET_ICONS: Partial<
  Record<RecordBucket, 'oil' | 'brakes' | 'tires' | 'gear' | 'workshop'>
> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'gear',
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
  const [categoryFilter, setCategoryFilter] = useState<CategoryFilter>(null);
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

  const visibleRecords = filterRecordsByCategory(records, categoryFilter);

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('maintenance.title')}
          subtitle={vehicle ? `${vehicle.make} ${vehicle.model}` : undefined}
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
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.filters}
              >
                <Pressable
                  onPress={() => setCategoryFilter(null)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: categoryFilter === null }}
                  style={({ pressed }) => [
                    styles.filterChip,
                    categoryFilter === null && styles.filterChipSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <AppIcon
                    name="history"
                    size={16}
                    color={categoryFilter === null ? MotorColors.surface : MotorColors.text}
                  />
                  <ThemedText
                    type="smallBold"
                    style={[
                      styles.filterText,
                      categoryFilter === null && styles.filterTextSelected,
                    ]}
                  >
                    {t('maintenance.filterAll')}
                  </ThemedText>
                </Pressable>
                {MAINTENANCE_FILTERS.map((category) => {
                  const selected = categoryFilter === category;
                  return (
                    <Pressable
                      key={category}
                      onPress={() => setCategoryFilter(category)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      style={({ pressed }) => [
                        styles.filterChip,
                        selected && styles.filterChipSelected,
                        pressed && styles.pressed,
                      ]}
                    >
                      {BUCKET_ICONS[category] ? (
                        <AppIcon
                          name={BUCKET_ICONS[category]!}
                          size={16}
                          color={selected ? MotorColors.surface : MotorColors.text}
                        />
                      ) : null}
                      <ThemedText
                        type="smallBold"
                        style={[styles.filterText, selected && styles.filterTextSelected]}
                      >
                        {t(`maintenance.categories.${category}`)}
                      </ThemedText>
                    </Pressable>
                  );
                })}
              </ScrollView>

              <OilScheduleCard
                vehicle={vehicle}
                schedule={schedule}
                loading={oilLoading}
                error={oilError}
                onRetry={refreshOil}
                language={language}
              />

              {visibleRecords.length === 0 && records.length > 0 ? (
                <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                  {t('maintenance.noRecordsInCategory')}
                </ThemedText>
              ) : visibleRecords.length === 0 ? (
                <View style={styles.empty}>
                  <View style={styles.emptyIconWrap}>
                    <AppIcon name="wrench" size={52} />
                  </View>
                  <ThemedText type="default" style={styles.emptyTitle}>
                    {t('maintenance.emptyTitle')}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                    {t('maintenance.emptyBody')}
                  </ThemedText>
                  <Pressable
                    onPress={() => router.push(`/maintenance/new?vehicleId=${vehicle.id}`)}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <ThemedText type="smallBold" style={styles.primaryButtonText}>
                      {t('maintenance.addRecord')}
                    </ThemedText>
                  </Pressable>
                </View>
              ) : (
                visibleRecords.map((record) => (
                  <MaintenanceRecordCard
                    key={record.id}
                    record={record}
                    vehicle={vehicle}
                    onPress={() => router.push(`/maintenance/${record.id}`)}
                  />
                ))
              )}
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
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  filters: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  filterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
  },
  filterChipSelected: {
    borderColor: MotorColors.action,
    backgroundColor: MotorColors.action,
  },
  filterText: {
    color: MotorColors.text,
  },
  filterTextSelected: {
    color: MotorColors.surface,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.six,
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
