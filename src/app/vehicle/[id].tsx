import { Link, Stack, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormField } from '@/components/form-field';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { archiveVehicle, updateOdometer } from '@/features/vehicles/repository';
import { formatDistance, distanceToKm, parseUserNumber } from '@/features/vehicles/units';
import { useVehicle } from '@/features/vehicles/use-vehicles';
import { useTheme } from '@/hooks/use-theme';
import { i18n } from '@/i18n';
import type { AppLanguage } from '@/i18n';
import { useState } from 'react';

function InfoRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.infoRow}>
      <ThemedText type="small" themeColor="textSecondary" style={styles.infoLabel}>
        {label}
      </ThemedText>
      <ThemedText type="default">{value}</ThemedText>
    </View>
  );
}

export default function VehicleDetailScreen() {
  const { t } = useTranslation();
  const theme = useTheme();
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);
  const { vehicle, isActive, loading, error, actionError, refresh, setActive } =
    useVehicle(vehicleId);
  const [odometerInput, setOdometerInput] = useState('');
  const [odometerError, setOdometerError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const language = i18n.language as AppLanguage;

  const submitOdometer = async () => {
    if (!vehicle) return;
    const parsed = parseUserNumber(odometerInput);
    if (!Number.isFinite(parsed) || parsed < 0) {
      setOdometerError(t('validation.invalidOdometer'));
      return;
    }
    try {
      updateOdometer(
        getDatabase(),
        vehicle.id,
        distanceToKm(parsed, vehicle.preferredDistanceUnit),
      );
      setOdometerError(null);
      setOdometerInput('');
      await refresh();
    } catch (storageError) {
      // The typed value stays in the field so the user can retry.
      console.error('Odometer update failed', storageError);
      setOdometerError(t('vehicles.odometerError'));
    }
  };

  const confirmArchive = () => {
    if (!vehicle) return;
    Alert.alert(t('vehicles.archiveTitle'), t('vehicles.archiveMessage'), [
      { text: t('common.cancel'), style: 'cancel' },
      {
        text: t('vehicles.archiveConfirm'),
        style: 'destructive',
        onPress: () => {
          try {
            archiveVehicle(getDatabase(), vehicle.id);
            router.back();
          } catch (storageError) {
            // Stay on screen and surface a translated, retryable error.
            console.error('Vehicle archive failed', storageError);
            setArchiveError(t('vehicles.archiveError'));
          }
        },
      },
    ]);
  };

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen
        options={{ title: vehicle ? `${vehicle.make} ${vehicle.model}` : t('vehicles.vehicle') }}
      />
      <SafeAreaView style={styles.safeArea} edges={['bottom', 'left', 'right']}>
        {loading ? (
          <ThemedView style={styles.centered}>
            <ActivityIndicator />
            <ThemedText type="small" themeColor="textSecondary">
              {t('states.loading')}
            </ThemedText>
          </ThemedView>
        ) : error || !vehicle ? (
          <ThemedView style={styles.centered}>
            <ThemedText type="smallBold">
              {error ? t('states.errorTitle') : t('vehicles.notFound')}
            </ThemedText>
            {error ? (
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
              >
                <ThemedText type="smallBold">{t('common.retry')}</ThemedText>
              </Pressable>
            ) : null}
          </ThemedView>
        ) : (
          <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
            <View style={styles.headerRow}>
              <ThemedText type="small" themeColor="textSecondary">
                {t(`vehicles.${vehicle.vehicleType}`)}
              </ThemedText>
              {isActive ? (
                <ThemedView type="backgroundSelected" style={styles.badge}>
                  <ThemedText type="smallBold">{t('vehicles.active')}</ThemedText>
                </ThemedView>
              ) : null}
            </View>

            <ThemedView type="backgroundElement" style={styles.section}>
              <InfoRow label={t('vehicles.make')} value={vehicle.make} />
              <InfoRow label={t('vehicles.model')} value={vehicle.model} />
              <InfoRow label={t('vehicles.year')} value={String(vehicle.year)} />
              <InfoRow label={t('vehicles.engine')} value={vehicle.engine} />
              <InfoRow
                label={t('vehicles.fuelType')}
                value={t(`vehicles.fuels.${vehicle.fuelType}`)}
              />
              <InfoRow
                label={t('vehicles.currentOdometer')}
                value={formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
              />
              {vehicle.notes ? <InfoRow label={t('vehicles.notes')} value={vehicle.notes} /> : null}
            </ThemedView>

            <FormField
              label={t('vehicles.updateOdometer')}
              value={odometerInput}
              onChangeText={setOdometerInput}
              keyboardType="decimal-pad"
              placeholder={
                vehicle.preferredDistanceUnit === 'mi' ? t('units.miles') : t('units.kilometres')
              }
              error={odometerError}
            />
            <Pressable
              onPress={submitOdometer}
              accessibilityRole="button"
              style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
            >
              <ThemedText type="smallBold">{t('vehicles.updateOdometer')}</ThemedText>
            </Pressable>

            <View style={styles.actions}>
              {!isActive ? (
                <Pressable
                  onPress={setActive}
                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: theme.backgroundSelected }]}
                >
                  <ThemedText type="smallBold">{t('vehicles.setActive')}</ThemedText>
                </Pressable>
              ) : null}
              {actionError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {t('vehicles.setActiveError')}
                </ThemedText>
              ) : null}
              {archiveError ? (
                <ThemedText type="small" style={styles.errorText}>
                  {archiveError}
                </ThemedText>
              ) : null}
              <Link href={`/vehicle/${vehicle.id}/edit`} asChild>
                <Pressable
                  accessibilityRole="button"
                  style={[styles.button, { backgroundColor: theme.backgroundElement }]}
                >
                  <ThemedText type="smallBold">{t('common.edit')}</ThemedText>
                </Pressable>
              </Link>
              <Pressable
                onPress={confirmArchive}
                accessibilityRole="button"
                style={[styles.button, styles.archiveButton]}
              >
                <ThemedText type="smallBold" style={styles.archiveText}>
                  {t('vehicles.archive')}
                </ThemedText>
              </Pressable>
            </View>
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
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
  },
  content: {
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  badge: {
    borderRadius: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  section: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    gap: Spacing.two,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  infoLabel: {
    flex: 1,
  },
  button: {
    borderRadius: Spacing.two,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  actions: {
    gap: Spacing.two,
  },
  archiveButton: {
    backgroundColor: MotorColors.errorSurface,
  },
  archiveText: {
    color: MotorColors.error,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
