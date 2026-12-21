import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import { i18n } from '@/i18n';
import type { AppLanguage } from '@/i18n';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';

export interface VehicleCardProps {
  vehicle: Vehicle;
  active: boolean;
  onPress: () => void;
  onSetActive: () => void;
}

export function VehicleCard({ vehicle, active, onPress, onSetActive }: VehicleCardProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const language = i18n.language as AppLanguage;

  return (
    <ThemedView type="backgroundElement" style={styles.card}>
      {/* Sibling pressables — "set active" must never trigger card navigation. */}
      <Pressable onPress={onPress} accessibilityRole="button" style={styles.info}>
        <View style={styles.titleRow}>
          <ThemedText type="smallBold">
            {vehicle.make} {vehicle.model}
          </ThemedText>
          {active ? (
            <ThemedView type="backgroundSelected" style={styles.badge}>
              <ThemedText type="smallBold">{t('vehicles.active')}</ThemedText>
            </ThemedView>
          ) : null}
        </View>
        <ThemedText type="small" themeColor="textSecondary">
          {t(`vehicles.${vehicle.vehicleType}`)} · {vehicle.year} ·{' '}
          {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
        </ThemedText>
      </Pressable>
      {!active ? (
        <Pressable
          onPress={onSetActive}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.setActive,
            pressed && { backgroundColor: theme.backgroundSelected },
          ]}
        >
          <ThemedText type="smallBold">{t('vehicles.setActive')}</ThemedText>
        </Pressable>
      ) : null}
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  card: {
    borderRadius: Spacing.three,
    padding: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  info: {
    flex: 1,
    gap: Spacing.half,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  badge: {
    borderRadius: Spacing.one,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  setActive: {
    borderRadius: Spacing.two,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.one,
  },
});
