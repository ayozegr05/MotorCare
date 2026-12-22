import { Stack, router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { FormField } from '@/components/form-field';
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
import { getDatabase } from '@/db/database';
import { archiveVehicle, updateOdometer } from '@/features/vehicles/repository';
import { formatDistance, distanceToKm, parseUserNumber } from '@/features/vehicles/units';
import { useVehicle } from '@/features/vehicles/use-vehicles';
import type { AppLanguage } from '@/i18n';
import { useCallback, useState } from 'react';

export default function VehicleDetailScreen() {
  const { t, i18n } = useTranslation();
  const { id } = useLocalSearchParams<{ id: string }>();
  const vehicleId = Number(id);
  const { vehicle, isActive, loading, error, actionError, refresh, setActive } =
    useVehicle(vehicleId);
  const [odometerInput, setOdometerInput] = useState('');
  const [odometerError, setOdometerError] = useState<string | null>(null);
  const [archiveError, setArchiveError] = useState<string | null>(null);
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  // Transient validation feedback: clear a stale odometer error whenever the
  // screen regains focus (e.g. after returning from a successful edit).
  useFocusEffect(
    useCallback(() => {
      setOdometerError(null);
    }, []),
  );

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

  const subtitle = vehicle
    ? [
        t(`vehicles.${vehicle.vehicleType}`),
        String(vehicle.year),
        vehicle.engine || null,
        t(`vehicles.fuels.${vehicle.fuelType}`),
      ]
        .filter(Boolean)
        .join(' · ')
    : undefined;

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          onBack={router.back}
          title={vehicle ? `${vehicle.make} ${vehicle.model}` : t('vehicles.vehicle')}
          subtitle={subtitle}
          leading={
            vehicle ? (
              <View style={styles.headerIconWrap}>
                <VehicleIcon
                  variant={vehicle.vehicleType}
                  size={38}
                  color={MotorColors.onPetroleum}
                />
              </View>
            ) : undefined
          }
          trailing={
            isActive ? (
              <View style={styles.headerBadge}>
                <ThemedText type="smallBold" style={styles.headerBadgeText}>
                  {t('vehicles.active').toUpperCase()}
                </ThemedText>
              </View>
            ) : undefined
          }
        >
          {vehicle ? (
            <ThemedText type="smallBold" style={styles.headerOdometer}>
              {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
            </ThemedText>
          ) : null}
        </ScreenHeader>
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
            {error ? (
              <Pressable
                onPress={refresh}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('common.retry')}
                </ThemedText>
              </Pressable>
            ) : null}
          </ThemedView>
        ) : (
          <ScrollView
            style={styles.scroll}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
          >
            {vehicle.notes ? (
              <View style={styles.card}>
                <ThemedText type="smallBold" style={styles.cardHeading}>
                  {t('vehicles.notes')}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {vehicle.notes}
                </ThemedText>
              </View>
            ) : null}

            <View style={styles.card}>
              <FormField
                label={t('vehicles.updateOdometer')}
                value={odometerInput}
                onChangeText={(v) => {
                  setOdometerInput(v);
                  setOdometerError(null);
                }}
                keyboardType="decimal-pad"
                placeholder={
                  vehicle.preferredDistanceUnit === 'mi' ? t('units.miles') : t('units.kilometres')
                }
                error={odometerError}
              />
              <Pressable
                onPress={submitOdometer}
                accessibilityRole="button"
                style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.primaryButtonText}>
                  {t('vehicles.updateOdometer')}
                </ThemedText>
              </Pressable>
            </View>

            <View style={styles.card}>
              {!isActive ? (
                <Pressable
                  onPress={setActive}
                  accessibilityRole="button"
                  style={({ pressed }) => [
                    styles.setActiveButton,
                    pressed && styles.setActivePressed,
                  ]}
                >
                  <ThemedText type="smallBold" style={styles.setActiveText}>
                    {t('vehicles.setActive')}
                  </ThemedText>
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
              <Pressable
                onPress={() => router.push(`/vehicle/${vehicle.id}/edit`)}
                accessibilityRole="button"
                style={({ pressed }) => [styles.editButton, pressed && styles.pressed]}
              >
                <ThemedText type="smallBold" style={styles.editButtonText}>
                  {t('common.edit')}
                </ThemedText>
              </Pressable>
              <Pressable
                onPress={confirmArchive}
                accessibilityRole="button"
                style={({ pressed }) => [styles.archiveButton, pressed && styles.pressed]}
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
    backgroundColor: MotorColors.background,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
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
  content: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  headerIconWrap: {
    width: 64,
    height: 64,
    borderRadius: Radii.card,
    backgroundColor: `${MotorColors.onPetroleum}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  headerBadge: {
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.action,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  headerBadgeText: {
    color: MotorColors.onPetroleum,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  headerOdometer: {
    color: MotorColors.onPetroleum,
    fontSize: 16,
    marginTop: Spacing.one,
  },
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.three,
    ...Shadows.card,
  },
  cardHeading: {
    color: MotorColors.text,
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
  setActiveButton: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.action,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  setActivePressed: {
    backgroundColor: `${MotorColors.action}1F`,
  },
  setActiveText: {
    color: MotorColors.action,
  },
  editButton: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  editButtonText: {
    color: MotorColors.text,
  },
  archiveButton: {
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.errorSurface,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
  },
  archiveText: {
    color: MotorColors.error,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
