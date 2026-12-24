import { Stack, router } from 'expo-router';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MaxContentWidth, MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { MaintenanceForm } from '@/features/maintenance/maintenance-form';
import { createMaintenanceRecord } from '@/features/maintenance/repository';
import { useMaintenanceRecords } from '@/features/maintenance/use-maintenance';
import { getDatabase } from '@/db/database';

export default function NewMaintenanceScreen() {
  const { t } = useTranslation();
  const { vehicle, loading, error, refresh } = useMaintenanceRecords();

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('maintenance.newTitle')}
          subtitle={vehicle ? `${vehicle.make} ${vehicle.model}` : undefined}
          onBack={router.back}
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
        ) : (
          <MaintenanceForm
            vehicleId={vehicle.id}
            distanceUnit={vehicle.preferredDistanceUnit}
            submitLabel={t('common.save')}
            onSubmit={(data) => {
              createMaintenanceRecord(getDatabase(), data);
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
    opacity: 0.85,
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
