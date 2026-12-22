import { Link, Stack, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { DotsIcon } from '@/components/nav-icons';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { VehicleIcon } from '@/components/vehicle-icon';
import {
  MaxContentWidth,
  MinTouchTarget,
  MotorColors,
  Radii,
  Shadows,
  Spacing,
} from '@/constants/theme';
import { VehicleCard } from '@/features/vehicles/vehicle-card';
import { useGarage } from '@/features/vehicles/use-vehicles';

export default function GarageScreen() {
  const { t } = useTranslation();
  const { vehicles, activeVehicleId, loading, error, actionError, refresh, setActive } =
    useGarage();

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum brand header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <View style={styles.brandBar}>
          <View style={styles.brandRow}>
            <View style={styles.brandTexts}>
              <ThemedText type="smallBold" style={styles.brandWordmark}>
                MotorCare
              </ThemedText>
              <ThemedText type="subtitle" style={styles.brandTitle}>
                {t('garage.myVehicles')}
              </ThemedText>
            </View>
            <Pressable
              onPress={() => router.replace('/settings')}
              accessibilityRole="button"
              accessibilityLabel={t('garage.openSettings')}
              style={({ pressed }) => [styles.menuButton, pressed && styles.pressed]}
            >
              <DotsIcon direction="vertical" size={20} color={MotorColors.onPetroleum} />
            </Pressable>
          </View>
        </View>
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
              {vehicles.length === 0 ? (
                <View style={styles.empty}>
                  <View style={styles.emptyIconWrap}>
                    <VehicleIcon variant="car" size={52} />
                  </View>
                  <ThemedText type="default" style={styles.emptyTitle}>
                    {t('garage.emptyTitle')}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                    {t('garage.emptyDescription')}
                  </ThemedText>
                  <Link href="/vehicle/new" asChild>
                    <Pressable
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                    >
                      <ThemedText type="smallBold" style={styles.primaryButtonText}>
                        {t('garage.addVehicle')}
                      </ThemedText>
                    </Pressable>
                  </Link>
                </View>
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
            </ScrollView>
          )}
          <Pressable
            onPress={() => router.push('/vehicle/new')}
            accessibilityRole="button"
            accessibilityLabel={t('garage.addVehicle')}
            style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
          >
            <ThemedText style={styles.fabIcon}>+</ThemedText>
          </Pressable>
        </View>
        <BottomNavBar active="vehicles" />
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
  brandBar: {
    backgroundColor: MotorColors.petroleum,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.four,
  },
  brandRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  brandTexts: {
    flex: 1,
    gap: Spacing.one,
  },
  menuButton: {
    width: MinTouchTarget,
    height: MinTouchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: -12,
  },
  content: {
    flex: 1,
  },
  brandWordmark: {
    color: MotorColors.onPetroleum,
    letterSpacing: 1.5,
    textTransform: 'uppercase',
    fontSize: 13,
  },
  brandTitle: {
    color: MotorColors.onPetroleum,
    fontSize: 28,
    lineHeight: 34,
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
    opacity: 0.85,
  },
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.six,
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
  fab: {
    position: 'absolute',
    right: Spacing.four,
    bottom: Spacing.four,
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: MotorColors.action,
    alignItems: 'center',
    justifyContent: 'center',
    ...Shadows.card,
    shadowOpacity: 0.2,
    elevation: 4,
  },
  fabIcon: {
    color: MotorColors.surface,
    fontSize: 28,
    lineHeight: 32,
    fontWeight: 600,
  },
  actionError: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
