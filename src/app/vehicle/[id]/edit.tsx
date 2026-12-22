import { Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { updateVehicle } from '@/features/vehicles/repository';
import { kmToDistance } from '@/features/vehicles/units';
import { useVehicle } from '@/features/vehicles/use-vehicles';
import { VehicleForm } from '@/features/vehicles/vehicle-form';
import type { VehicleFormValues } from '@/features/vehicles/validation';

export default function EditVehicleScreen() {
  const { t } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const { vehicle, loading, error } = useVehicle(Number(id));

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
        <ScreenHeader title={t('vehicles.editTitle')} onBack={router.back} />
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
              updateVehicle(getDatabase(), vehicle.id, data);
              router.back();
            }}
          />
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    backgroundColor: 'transparent',
  },
});
