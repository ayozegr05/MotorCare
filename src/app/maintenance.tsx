import { Stack, router } from 'expo-router';
import { useMemo } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MaxContentWidth, MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { saveLastConsultedVehicleId } from '@/features/vehicles/active-vehicle';
import { useGarage } from '@/features/vehicles/use-vehicles';
import { VehicleCard } from '@/features/vehicles/vehicle-card';
import type { Vehicle } from '@/features/vehicles/types';

/**
 * Active ("in use") vehicles first; the rest keep their stable list order.
 */
function orderBySelection(vehicles: Vehicle[], activeIds: Set<number>): Vehicle[] {
  return [...vehicles].sort((a, b) => Number(activeIds.has(b.id)) - Number(activeIds.has(a.id)));
}

/**
 * Maintenance tab entry — always asks which vehicle to consult instead of
 * silently opening the remembered one. Picking a card stores the selection
 * as the remembered vehicle and opens its contextual maintenance.
 */
export default function MaintenanceVehiclePickerScreen() {
  const { t } = useTranslation();
  const { vehicles, activeVehicleIds, loading, error, actionError, refresh } = useGarage();

  const activeIds = useMemo(() => new Set(activeVehicleIds), [activeVehicleIds]);
  const ordered = useMemo(() => orderBySelection(vehicles, activeIds), [vehicles, activeIds]);

  const select = (vehicleId: number) => {
    // Consulting a vehicle never marks it active — "active" is a manual
    // "in use" flag toggled from the garage. The last-consulted id is only
    // a fallback context for flows launched without a vehicle.
    saveLastConsultedVehicleId(vehicleId).catch((saveError) =>
      console.error('Last consulted vehicle could not be saved', saveError),
    );
    router.push(`/maintenance/vehicle/${vehicleId}`);
  };

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('maintenance.selectVehicle')}
          onBack={() => router.replace('/')}
          variant="compact"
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
                {t('garage.loadError')}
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
          ) : vehicles.length === 0 ? (
            <ThemedView style={styles.centered}>
              <View style={styles.emptyIconWrap}>
                <VehicleIcon variant="car" size={52} />
              </View>
              <ThemedText type="default" style={styles.emptyTitle}>
                {t('garage.emptyTitle')}
              </ThemedText>
              <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                {t('garage.emptyDescription')}
              </ThemedText>
              <Pressable
                onPress={() => router.push('/vehicle/new')}
                accessibilityRole="button"
                accessibilityLabel={t('garage.addVehicle')}
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('garage.addVehicle')}
                </ThemedText>
              </Pressable>
            </ThemedView>
          ) : (
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
            >
              {actionError ? (
                <ThemedText type="small" style={styles.actionError}>
                  {t('vehicles.setActiveError')}
                </ThemedText>
              ) : null}
              {ordered.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  active={activeIds.has(vehicle.id)}
                  onPress={() => select(vehicle.id)}
                />
              ))}
            </ScrollView>
          )}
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
  actionError: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
