import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MaxContentWidth, MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { MaintenanceRecordCard } from '@/features/maintenance/maintenance-record-card';
import {
  filterRecordsByCategory,
  MAINTENANCE_FILTERS,
  type RecordBucket,
} from '@/features/maintenance/record-filter';
import { useMaintenanceRecords } from '@/features/maintenance/use-maintenance';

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
  parts: 'gear',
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
  const { t } = useTranslation();
  const { vehicle, records, loading, error, refresh } = useMaintenanceRecords(Number(id));

  const bucket = parseBucket(bucketParam);
  const visibleRecords = bucket === 'all' ? records : filterRecordsByCategory(records, bucket);
  const iconName: AppIconName = bucket === 'all' ? 'history' : (BUCKET_ICONS[bucket] ?? 'wrench');
  const title =
    bucket === 'all' ? t('maintenance.historyTitle') : t(`maintenance.categories.${bucket}`);

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={title}
          variant="compact"
          leading={<AppIcon name={iconName} size={26} color={MotorColors.onPetroleum} />}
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
              <Pressable
                onPress={() => router.push(`/maintenance/new?vehicleId=${vehicle.id}`)}
                accessibilityRole="button"
                accessibilityLabel={t('maintenance.addRecord')}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('maintenance.addRecord')}
                </ThemedText>
              </Pressable>

              {visibleRecords.length === 0 ? (
                <View style={styles.empty}>
                  <View style={styles.emptyIconWrap}>
                    <AppIcon name={iconName} size={52} />
                  </View>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                    {t('maintenance.noRecordsInCategory')}
                  </ThemedText>
                </View>
              ) : (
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
              )}
            </ScrollView>
          )}
        </View>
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
