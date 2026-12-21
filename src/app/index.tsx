import { Link, Stack, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { LanguageSelector } from '@/components/language-selector';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Spacing } from '@/constants/theme';
import { VehicleCard } from '@/features/vehicles/vehicle-card';
import { useGarage } from '@/features/vehicles/use-vehicles';
import { useTheme } from '@/hooks/use-theme';

export default function GarageScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { vehicles, activeVehicleId, loading, error, actionError, refresh, setActive } =
    useGarage();

  const addButton = (
    <Link href="/vehicle/new" asChild>
      <Pressable
        accessibilityRole="button"
        style={[styles.addButton, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">{t('garage.addVehicle')}</ThemedText>
      </Pressable>
    </Link>
  );

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: t('garage.title') }} />
      <SafeAreaView style={styles.safeArea} edges={['bottom', 'left', 'right']}>
        {loading ? (
          <ThemedView style={styles.centered}>
            <ActivityIndicator />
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
              style={[styles.retryButton, { backgroundColor: theme.backgroundSelected }]}
            >
              <ThemedText type="smallBold">{t('common.retry')}</ThemedText>
            </Pressable>
          </ThemedView>
        ) : (
          <ScrollView contentContainerStyle={styles.list} keyboardShouldPersistTaps="handled">
            {actionError ? (
              <ThemedText type="small" style={styles.actionError}>
                {t('vehicles.setActiveError')}
              </ThemedText>
            ) : null}
            {vehicles.length === 0 ? (
              <ThemedView style={styles.empty}>
                <ThemedText type="subtitle" style={styles.centeredText}>
                  {t('garage.emptyTitle')}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                  {t('garage.emptyDescription')}
                </ThemedText>
              </ThemedView>
            ) : (
              vehicles.map((vehicle) => (
                <VehicleCard
                  key={vehicle.id}
                  vehicle={vehicle}
                  active={vehicle.id === activeVehicleId}
                  onPress={() => router.push(`/vehicle/${vehicle.id}`)}
                  onSetActive={() => setActive(vehicle.id)}
                />
              ))
            )}
            {addButton}
            <LanguageSelector />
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
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
    paddingBottom: Spacing.three,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
  },
  centeredText: {
    textAlign: 'center',
  },
  retryButton: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.four,
    paddingVertical: Spacing.two,
  },
  list: {
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.six,
    paddingHorizontal: Spacing.four,
  },
  addButton: {
    borderRadius: Spacing.three,
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  actionError: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
