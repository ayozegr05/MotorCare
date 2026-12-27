import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import {
  MaxContentWidth,
  MinTouchTarget,
  MotorColors,
  Radii,
  Shadows,
  Spacing,
} from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { confirmDeleteMaintenanceRecord } from '@/features/maintenance/record-actions';
import { recordBucket } from '@/features/maintenance/record-filter';
import { oilFilterIncluded } from '@/features/maintenance/types';
import { deleteMaintenanceRecord } from '@/features/maintenance/repository';
import { useMaintenanceRecord } from '@/features/maintenance/use-maintenance';
import { formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate, formatCurrency, formatLiters } from '@/lib/format';

export default function MaintenanceRecordScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const recordId = Number(id);
  const { vehicle, record, loading, error, refresh } = useMaintenanceRecord(recordId);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  const confirmDelete = () => {
    if (!record) return;
    confirmDeleteMaintenanceRecord({
      t,
      recordId: record.id,
      deleteRecord: (rid) => deleteMaintenanceRecord(getDatabase(), rid),
      onDeleted: () => router.back(),
      onError: () => setDeleteError(t('maintenance.deleteError')),
    });
  };

  const rows = record
    ? ([
        {
          label: t('maintenance.category'),
          value: t(`maintenance.categories.${recordBucket(record)}`),
        },
        { label: t('maintenance.date'), value: formatCalendarDate(record.performedAt, language) },
        {
          label: t('maintenance.odometer', {
            unit:
              vehicle &&
              t(vehicle.preferredDistanceUnit === 'km' ? 'units.kilometer' : 'units.mile'),
          }),
          value:
            record.odometerKm !== null && vehicle
              ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
              : '—',
        },
        {
          label: t('maintenance.cost'),
          value: record.cost !== null ? formatCurrency(record.cost, 'EUR', language) : '—',
        },
        { label: t('maintenance.provider'), value: record.provider ?? '—' },
        ...(record.category === 'parts'
          ? ([
              {
                label: t('maintenance.atWorkshop'),
                value:
                  record.atWorkshop == null
                    ? '—'
                    : record.atWorkshop
                      ? t('common.yes')
                      : t('common.no'),
              },
            ] as const)
          : []),
        { label: t('maintenance.notes'), value: record.notes ?? '—' },
        ...(record.oil
          ? ([
              { label: t('maintenance.oilType'), value: record.oil.oilType ?? '—' },
              {
                label: t('maintenance.oilFilter'),
                value: oilFilterIncluded(record.oil) ? t('maintenance.filterIncluded') : '—',
              },
              {
                label: t('maintenance.oilLiters'),
                value: record.oil.liters !== null ? formatLiters(record.oil.liters, language) : '—',
              },
            ] as const)
          : []),
      ] as const)
    : [];

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={
            record ? t(`maintenance.categories.${recordBucket(record)}`) : t('maintenance.record')
          }
          subtitle={vehicle ? `${vehicle.make} ${vehicle.model}` : undefined}
          onBack={router.back}
          actions={
            record ? (
              <Pressable
                onPress={() => router.push(`/maintenance/${record.id}/edit`)}
                accessibilityRole="button"
                accessibilityLabel={t('maintenance.editRecord')}
                hitSlop={Spacing.two}
                style={({ pressed }) => [styles.headerButton, pressed && styles.pressed]}
              >
                <AppIcon name="edit" size={22} color={MotorColors.onPetroleum} />
              </Pressable>
            ) : undefined
          }
        />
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
        ) : !record ? (
          <ThemedView style={styles.centered}>
            <View style={styles.emptyIconWrap}>
              <AppIcon name="wrench" size={52} />
            </View>
            <ThemedText type="default" style={styles.emptyTitle}>
              {t('maintenance.notFound')}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
              {vehicle ? t('maintenance.notFoundBody') : t('maintenance.noActiveBody')}
            </ThemedText>
            <Pressable
              onPress={() => router.back()}
              accessibilityRole="button"
              style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
            >
              <ThemedText type="smallBold" style={styles.primaryButtonText}>
                {t('common.back')}
              </ThemedText>
            </Pressable>
          </ThemedView>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            <View style={styles.card}>
              {rows.map((row) => (
                <View key={row.label} style={styles.row}>
                  <ThemedText type="small" themeColor="textSecondary">
                    {row.label}
                  </ThemedText>
                  <ThemedText type="default" style={styles.rowValue}>
                    {row.value}
                  </ThemedText>
                </View>
              ))}
            </View>

            <View style={styles.card}>
              {deleteError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {deleteError}
                </ThemedText>
              ) : null}
              <Pressable
                onPress={() => router.push(`/maintenance/${record.id}/edit`)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
              >
                <AppIcon name="edit" size={18} color={MotorColors.text} />
                <ThemedText type="smallBold" style={styles.editButtonText}>
                  {t('common.edit')}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmDelete}
                accessibilityRole="button"
                style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
              >
                <AppIcon name="delete" size={18} color={MotorColors.error} />
                <ThemedText type="smallBold" style={styles.deleteText}>
                  {t('maintenance.deleteRecord')}
                </ThemedText>
              </Pressable>
            </View>
          </ScrollView>
        )}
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
  scroll: {
    flex: 1,
  },
  content: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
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
  headerButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: `${MotorColors.onPetroleum}1F`,
  },
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.three,
    ...Shadows.card,
  },
  row: {
    gap: Spacing.half,
  },
  rowValue: {
    color: MotorColors.text,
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
  editButton: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  editButtonText: {
    color: MotorColors.text,
  },
  deleteButton: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.errorSurface,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  deleteText: {
    color: MotorColors.error,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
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
