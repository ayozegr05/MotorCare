import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ConfirmDialog } from '@/components/confirm-dialog';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { OilIntervalsSection } from '@/features/maintenance/oil-intervals-form';
import {
  changeOilTimeUnit,
  listUsedOilTypes,
  oilConfigToFormValues,
  saveOilMaintenanceConfig,
  validateOilIntervals,
  type OilIntervalField,
  type OilIntervalFormValues,
  type OilTimeUnit,
} from '@/features/maintenance/oil-intervals';
import { useOilMaintenance } from '@/features/maintenance/use-maintenance';
import { archiveVehicle, updateVehicle } from '@/features/vehicles/repository';
import { kmToDistance } from '@/features/vehicles/units';
import { useVehicle } from '@/features/vehicles/use-vehicles';
import { VehicleForm } from '@/features/vehicles/vehicle-form';
import type { VehicleFormValues } from '@/features/vehicles/validation';

/**
 * Edit vehicle — the only place where vehicle data, odometer/unit and oil
 * intervals are edited. The detail screen stays a read-only view
 * (docs/DESIGN.md §3). Archive lives here as a secondary action.
 */
export default function EditVehicleScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);
  const { vehicle, loading, error } = useVehicle(vehicleId);
  const {
    config,
    loading: oilLoading,
    error: oilError,
    refresh: refreshOil,
  } = useOilMaintenance(vehicleId);
  const [oilValues, setOilValues] = useState<OilIntervalFormValues>({
    oilType: '',
    oilChangeKm: '',
    oilChangeTime: '',
    oilChangeUnit: 'months',
    levelCheckTime: '',
    levelCheckUnit: 'months',
  });
  const [oilEdited, setOilEdited] = useState(false);
  const [oilErrors, setOilErrors] = useState<Partial<Record<OilIntervalField, string>>>({});
  const [oilTypeChips, setOilTypeChips] = useState<string[]>([]);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);

  // Quick-pick chips come from the user's own oil-type history; a failed read
  // just leaves the field without chips.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => listUsedOilTypes(getDatabase()))
      .then((types) => {
        if (!cancelled) setOilTypeChips(types);
      })
      .catch((loadError) => {
        console.error('Used oil types could not be loaded', loadError);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  // The form mirrors persisted config until the user starts typing.
  const oilFormValues =
    oilEdited || !vehicle
      ? oilValues
      : oilConfigToFormValues(config, vehicle.preferredDistanceUnit);

  const distanceUnitLabel =
    vehicle?.preferredDistanceUnit === 'mi' ? t('units.miles') : t('units.kilometres');

  const setOil = (field: OilIntervalField, value: string) => {
    setOilValues({ ...oilFormValues, [field]: value });
    setOilEdited(true);
  };

  const setOilUnit = (which: 'oilChange' | 'levelCheck', unit: OilTimeUnit) => {
    setOilValues(changeOilTimeUnit(oilFormValues, which, unit));
    setOilEdited(true);
  };

  /**
   * Runs after vehicle validation passed. Oil intervals are validated too —
   * on failure the vehicle is NOT updated and the fields keep their values.
   */
  const validateOil = () => {
    if (!vehicle || oilLoading || oilError) return false;
    // Interval months ↔ stored days is an approximation — an untouched section
    // is never rewritten, so stored values can't silently drift.
    if (!oilEdited) return true;
    const result = validateOilIntervals(oilFormValues, vehicle.preferredDistanceUnit);
    if (!result.success) {
      setOilErrors(
        Object.fromEntries(
          Object.keys(result.errors).map((field) => [field, t('validation.invalidInterval')]),
        ),
      );
      return false;
    }
    setOilErrors({});
    saveOilMaintenanceConfig(getDatabase(), vehicle.id, result.data);
    return true;
  };

  const confirmDelete = () => setConfirming(true);

  const deleteVehicle = () => {
    if (!vehicle) return;
    setConfirming(false);
    try {
      archiveVehicle(getDatabase(), vehicle.id);
      /* Land in the garage, not one level up: back() would resurface the
       * vehicle detail, which would render the just-archived ghost. */
      router.dismissAll();
    } catch (storageError) {
      console.error('Vehicle archive failed', storageError);
      setArchiveError(t('vehicles.deleteError'));
    }
  };

  const initial: Partial<VehicleFormValues> | undefined = vehicle
    ? {
        vehicleType: vehicle.vehicleType,
        make: vehicle.make,
        model: vehicle.model,
        year: String(vehicle.year),
        engine: vehicle.engine,
        fuelType: vehicle.fuelType,
        // Odometer shown in the vehicle's preferred unit, rounded to keep the
        // pre-fill clean after the km→unit conversion.
        odometer: String(
          Math.round(kmToDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit) * 1000) / 1000,
        ),
        preferredDistanceUnit: vehicle.preferredDistanceUnit,
        photoUri: vehicle.photoUri,
        notes: vehicle.notes,
      }
    : undefined;

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader variant="compact" title={t('vehicles.editTitle')} onBack={router.back} />
        {loading ? (
          <ThemedView style={styles.centered}>
            <ActivityIndicator color={MotorColors.action} size="large" />
            <ThemedText type="small" themeColor="textSecondary">
              {t('states.loading')}
            </ThemedText>
          </ThemedView>
        ) : error || !vehicle ? (
          <ThemedView style={styles.centered}>
            <ThemedText type="smallBold">
              {error ? t('states.errorTitle') : t('vehicles.notFound')}
            </ThemedText>
          </ThemedView>
        ) : (
          <VehicleForm
            initial={initial}
            canonicalOdometerKm={vehicle.odometerKm}
            submitLabel={t('common.save')}
            onSubmit={async (data) => {
              if (!validateOil()) return;
              updateVehicle(getDatabase(), vehicle.id, data);
              router.back();
            }}
            footer={
              <View style={styles.footer}>
                {archiveError ? (
                  <ThemedText type="small" style={styles.errorText}>
                    {archiveError}
                  </ThemedText>
                ) : null}
                <Pressable
                  onPress={confirmDelete}
                  accessibilityRole="button"
                  style={({ pressed }) => [styles.deleteButton, pressed && styles.pressed]}
                >
                  <ThemedText type="smallBold" style={styles.deleteText}>
                    {t('vehicles.delete')}
                  </ThemedText>
                </Pressable>
              </View>
            }
          >
            <OilIntervalsSection
              values={oilFormValues}
              onChange={setOil}
              onUnitChange={setOilUnit}
              errors={oilErrors}
              distanceUnitLabel={distanceUnitLabel}
              distanceUnit={vehicle.preferredDistanceUnit}
              oilTypeChips={oilTypeChips}
              loading={oilLoading}
              error={oilError}
              onRetry={refreshOil}
            />
          </VehicleForm>
        )}
        <ConfirmDialog
          visible={confirming}
          destructive
          title={t('vehicles.deleteTitle')}
          message={t('vehicles.deleteMessage')}
          confirmLabel={t('common.delete')}
          cancelLabel={t('common.cancel')}
          onConfirm={deleteVehicle}
          onCancel={() => setConfirming(false)}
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
    backgroundColor: 'transparent',
  },
  footer: {
    gap: Spacing.three,
    paddingBottom: Spacing.four,
  },
  // Secondary destructive action: pale red surface + dark red label, a very
  // subtle border for definition — same width/height as Guardar, clearly the
  // lower-priority of the two buttons.
  deleteButton: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: `${MotorColors.error}33`,
    minHeight: MinTouchTarget,
    backgroundColor: MotorColors.errorSurface,
  },
  deleteText: {
    color: MotorColors.error,
  },
  pressed: {
    opacity: 0.65,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
