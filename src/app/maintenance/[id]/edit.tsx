import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { MaintenanceForm } from '@/features/maintenance/maintenance-form';
import { updateMaintenanceRecord } from '@/features/maintenance/repository';
import { useMaintenanceRecord } from '@/features/maintenance/use-maintenance';
import { maintenanceRecordToFormValues } from '@/features/maintenance/validation';
import { formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';

export default function EditMaintenanceScreen() {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vehicle, record, loading, error, refresh } = useMaintenanceRecord(Number(id));

  // Any exit (header arrow, Cancelar, hardware back) with unsaved changes
  // asks first — same discard dialog as the record detail screen.
  const [formDirty, setFormDirty] = useState(false);
  const [discarding, setDiscarding] = useState(false);
  const requestExit = useCallback(() => {
    if (formDirty) {
      setDiscarding(true);
    } else {
      router.back();
    }
  }, [formDirty]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
        requestExit();
        return true;
      });
      return () => subscription.remove();
    }, [requestExit]),
  );

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('maintenance.editTitle')}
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
          onBack={requestExit}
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
        ) : !record || !vehicle ? (
          <ThemedView style={styles.centered}>
            <ThemedText type="smallBold">{t('maintenance.notFound')}</ThemedText>
          </ThemedView>
        ) : (
          <MaintenanceForm
            vehicleId={vehicle.id}
            distanceUnit={vehicle.preferredDistanceUnit}
            initial={maintenanceRecordToFormValues(record, vehicle.preferredDistanceUnit)}
            categoryLocked
            canonicalOdometerKm={record.odometerKm}
            submitLabel={t('common.save')}
            onCancel={requestExit}
            onDirtyChange={setFormDirty}
            onSubmit={(data) => {
              const { vehicleId: _vehicleId, ...fields } = data;
              updateMaintenanceRecord(getDatabase(), record.id, fields);
              router.back();
            }}
          />
        )}
        <ConfirmDialog
          visible={discarding}
          title={t('maintenance.discardTitle')}
          message={t('maintenance.discardMessage')}
          confirmLabel={t('maintenance.discard')}
          cancelLabel={t('common.cancel')}
          onConfirm={() => {
            setDiscarding(false);
            router.back();
          }}
          onCancel={() => setDiscarding(false)}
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
});
