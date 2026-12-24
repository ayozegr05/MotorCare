import { Stack, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { WrenchIcon } from '@/components/nav-icons';
import { ScreenHeader } from '@/components/screen-header';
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
import { MaintenanceRecordCard } from '@/features/maintenance/maintenance-record-card';
import { useMaintenanceRecords } from '@/features/maintenance/use-maintenance';

export default function MaintenanceScreen() {
  const { t } = useTranslation();
  const { vehicle, records, loading, error, refresh } = useMaintenanceRecords();

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('maintenance.title')}
          subtitle={vehicle ? `${vehicle.make} ${vehicle.model}` : undefined}
          onBack={() => router.replace('/')}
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
            <ScrollView
              style={styles.scroll}
              contentContainerStyle={styles.list}
              keyboardShouldPersistTaps="handled"
            >
              {records.length === 0 ? (
                <View style={styles.empty}>
                  <View style={styles.emptyIconWrap}>
                    <WrenchIcon size={52} color={MotorColors.petroleum} />
                  </View>
                  <ThemedText type="default" style={styles.emptyTitle}>
                    {t('maintenance.emptyTitle')}
                  </ThemedText>
                  <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
                    {t('maintenance.emptyBody')}
                  </ThemedText>
                  <Pressable
                    onPress={() => router.push('/maintenance/new')}
                    accessibilityRole="button"
                    style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
                  >
                    <ThemedText type="smallBold" style={styles.primaryButtonText}>
                      {t('maintenance.addRecord')}
                    </ThemedText>
                  </Pressable>
                </View>
              ) : (
                records.map((record) => (
                  <MaintenanceRecordCard
                    key={record.id}
                    record={record}
                    vehicle={vehicle}
                    onPress={() => router.push(`/maintenance/${record.id}`)}
                  />
                ))
              )}
            </ScrollView>
          )}
          {vehicle !== null && !loading && !error ? (
            <Pressable
              onPress={() => router.push('/maintenance/new')}
              accessibilityRole="button"
              accessibilityLabel={t('maintenance.addRecord')}
              style={({ pressed }) => [styles.fab, pressed && styles.pressed]}
            >
              <ThemedText style={styles.fabIcon}>+</ThemedText>
            </Pressable>
          ) : null}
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
});
