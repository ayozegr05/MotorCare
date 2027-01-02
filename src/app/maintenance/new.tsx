import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { AppIcon } from '@/components/app-icon';
import { ConfirmDialog } from '@/components/confirm-dialog';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MaxContentWidth, MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { MaintenanceForm } from '@/features/maintenance/maintenance-form';
import type { MaintenanceCategory } from '@/features/maintenance/types';
import { getOilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import { createMaintenanceRecord } from '@/features/maintenance/repository';
import { linkManualReminderToRecord } from '@/features/reminders/repository';
import { useMaintenanceRecords } from '@/features/maintenance/use-maintenance';
import { convertOdometerText, formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { getDatabase } from '@/db/database';

function recommendedOilType(vehicleId: number): string {
  try {
    return getOilMaintenanceConfig(getDatabase(), vehicleId)?.oilType ?? '';
  } catch (error) {
    console.error('Oil maintenance config could not be loaded', error);
    return '';
  }
}

const LOCKABLE_CATEGORIES = ['oil', 'brakes', 'tires', 'parts'] as const;

export default function NewMaintenanceScreen() {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const { vehicleId, category, quick, reminderId } = useLocalSearchParams<{
    vehicleId?: string;
    category?: string;
    quick?: string;
    reminderId?: string;
  }>();
  /* Registering through a manual reminder links the new record to it — the
   * reminder's cadence recomputes from real data and its sheet row gains
   * the navigation chevron. Synced kinds need no link: their baseline IS
   * the latest oil record already. */
  const linkReminder = (createdId: number) => {
    const manualId = Number(reminderId ?? 0);
    if (manualId > 0) {
      linkManualReminderToRecord(getDatabase(), manualId, createdId);
    }
  };
  const { vehicle, loading, error, refresh } = useMaintenanceRecords(
    vehicleId ? Number(vehicleId) : undefined,
  );
  // Category-scoped entries (e.g. "Registrar cambio" from Aceite) lock the
  // chips away; generic flows keep the selector.
  const lockedCategory = LOCKABLE_CATEGORIES.includes(
    category as (typeof LOCKABLE_CATEGORIES)[number],
  )
    ? (category as MaintenanceCategory)
    : undefined;
  /* `quick=workshop` renders the standard form in Taller mode — the same
   * fields the record's detail/edit offers (no create↔edit divergence),
   * with serviceLocation fixed to 'workshop' and the location chips hidden. */
  const workshopQuick = quick === 'workshop';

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
          title={
            workshopQuick
              ? t('maintenance.newWorkshopJobTitle')
              : lockedCategory === 'parts'
                ? t('maintenance.newPartTitle')
                : t('maintenance.newTitle')
          }
          variant="compact"
          subtitle={
            vehicle
              ? `${workshopQuick ? `${t('maintenance.categories.workshop')} · ` : ''}${lockedCategory === 'brakes' || lockedCategory === 'tires' || lockedCategory === 'parts' ? `${t(`maintenance.categories.${lockedCategory}`)} · ` : ''}${vehicle.make} ${vehicle.model} ·`
              : undefined
          }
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
        ) : workshopQuick ? (
          <MaintenanceForm
            vehicleId={vehicle.id}
            distanceUnit={vehicle.preferredDistanceUnit}
            workshopQuick
            initial={{
              serviceLocation: 'workshop',
              /* The odometer pre-fills with the vehicle's current mileage. */
              odometer: convertOdometerText(
                String(vehicle.odometerKm),
                'km',
                vehicle.preferredDistanceUnit,
              ),
            }}
            submitLabel={t('common.save')}
            onCancel={requestExit}
            onDirtyChange={setFormDirty}
            onSubmit={(data) => {
              const created = createMaintenanceRecord(getDatabase(), data);
              linkReminder(created.id);
              router.back();
            }}
          />
        ) : (
          <MaintenanceForm
            vehicleId={vehicle.id}
            distanceUnit={vehicle.preferredDistanceUnit}
            // The vehicle's recommended oil type pre-fills the record field;
            // a config read failure just leaves the field empty.
            initial={{
              ...(lockedCategory ? { category: lockedCategory } : {}),
              oilType: recommendedOilType(vehicle.id),
            }}
            categoryLocked={lockedCategory !== undefined}
            submitLabel={t('common.save')}
            onCancel={requestExit}
            onDirtyChange={setFormDirty}
            onSubmit={(data) => {
              const created = createMaintenanceRecord(getDatabase(), data);
              linkReminder(created.id);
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
