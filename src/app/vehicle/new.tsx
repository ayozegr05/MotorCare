import { Stack, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { Alert, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { OilIntervalsSection } from '@/features/maintenance/oil-intervals-form';
import {
  changeOilTimeUnit,
  oilConfigToFormValues,
  validateOilIntervals,
  type OilIntervalField,
  type OilIntervalFormValues,
  type OilTimeUnit,
} from '@/features/maintenance/oil-intervals';
import { ensureActiveVehicleId } from '@/features/vehicles/active-vehicle';
import { createVehicleWithOilConfig } from '@/features/vehicles/create-vehicle';
import type { DistanceUnit } from '@/features/vehicles/types';
import { convertOdometerText } from '@/features/vehicles/units';
import { VehicleForm } from '@/features/vehicles/vehicle-form';

interface CreateOilSectionProps {
  distanceUnit: DistanceUnit;
  values: OilIntervalFormValues;
  errors: Partial<Record<OilIntervalField, string>>;
  onFieldChange: (field: OilIntervalField, value: string) => void;
  onUnitChange: (which: 'oilChange' | 'levelCheck', unit: OilTimeUnit) => void;
  onDistanceUnitChange: (from: DistanceUnit, to: DistanceUnit) => void;
}

/**
 * Oil section for the create flow. A brand-new vehicle has no oil history, so
 * no history chips — the SAE catalog suggestions inside the field still apply.
 * Switching the vehicle's distance unit mid-entry converts the typed distance
 * so the number keeps meaning the same physical interval (the same rule the
 * odometer field applies inside VehicleForm).
 */
function CreateOilSection({
  distanceUnit,
  values,
  errors,
  onFieldChange,
  onUnitChange,
  onDistanceUnitChange,
}: CreateOilSectionProps) {
  const { t } = useTranslation();
  const previousUnit = useRef(distanceUnit);
  useEffect(() => {
    if (previousUnit.current === distanceUnit) {
      return;
    }
    const previous = previousUnit.current;
    previousUnit.current = distanceUnit;
    onDistanceUnitChange(previous, distanceUnit);
  }, [distanceUnit, onDistanceUnitChange]);

  return (
    <OilIntervalsSection
      values={values}
      onChange={onFieldChange}
      onUnitChange={onUnitChange}
      errors={errors}
      distanceUnitLabel={distanceUnit === 'mi' ? t('units.miles') : t('units.kilometres')}
      distanceUnit={distanceUnit}
      oilTypeChips={[]}
      loading={false}
      error={false}
      onRetry={() => {}}
    />
  );
}

export default function NewVehicleScreen() {
  const { t } = useTranslation();
  const [oilValues, setOilValues] = useState<OilIntervalFormValues>(() =>
    oilConfigToFormValues(null, 'km'),
  );
  const [oilErrors, setOilErrors] = useState<Partial<Record<OilIntervalField, string>>>({});

  const setOil = (field: OilIntervalField, value: string) =>
    setOilValues((v) => ({ ...v, [field]: value }));

  const setOilUnit = (which: 'oilChange' | 'levelCheck', unit: OilTimeUnit) =>
    setOilValues((v) => changeOilTimeUnit(v, which, unit));

  const convertOilDistance = (from: DistanceUnit, to: DistanceUnit) =>
    setOilValues((v) => ({ ...v, oilChangeKm: convertOdometerText(v.oilChangeKm, from, to) }));

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader variant="compact" title={t('vehicles.createTitle')} onBack={router.back} />
        <VehicleForm
          submitLabel={t('common.save')}
          onSubmit={async (data) => {
            const oilResult = validateOilIntervals(oilValues, data.preferredDistanceUnit);
            if (!oilResult.success) {
              setOilErrors(
                Object.fromEntries(
                  Object.keys(oilResult.errors).map((field) => [
                    field,
                    t('validation.invalidInterval'),
                  ]),
                ),
              );
              return;
            }
            setOilErrors({});
            // Vehicle + optional oil config persist atomically: a failed
            // config write rolls the vehicle insert back rather than leaving
            // a silent partial creation. Persistence errors surface through
            // submitVehicleForm's `vehicles.saveError` path.
            const created = createVehicleWithOilConfig(getDatabase(), data, oilResult.data);

            // First vehicle becomes active automatically when none is set. A
            // failed preference read or write must not block creation — and a
            // read failure must never overwrite an existing preference.
            try {
              await ensureActiveVehicleId(getDatabase(), created.id);
            } catch (error) {
              console.error('Active vehicle preference could not be saved', error);
              Alert.alert(t('states.errorTitle'), t('vehicles.setActiveError'));
            }
            router.back();
          }}
        >
          {(formValues) => (
            <CreateOilSection
              distanceUnit={formValues.preferredDistanceUnit as DistanceUnit}
              values={oilValues}
              errors={oilErrors}
              onFieldChange={setOil}
              onUnitChange={setOilUnit}
              onDistanceUnitChange={convertOilDistance}
            />
          )}
        </VehicleForm>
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
});
