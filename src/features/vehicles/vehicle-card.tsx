import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { ThemedText } from '@/components/themed-text';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import type { AppLanguage } from '@/i18n';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';

export interface VehicleCardProps {
  vehicle: Vehicle;
  active: boolean;
  onPress: () => void;
  /** When omitted the active toggle is not rendered (picker contexts). */
  onToggleActive?: () => void;
}

export function VehicleCard({ vehicle, active, onPress, onToggleActive }: VehicleCardProps) {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  return (
    <View style={styles.card}>
      {/* Sibling pressables — "set active" must never trigger card navigation. */}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={`${vehicle.make} ${vehicle.model}`}
        style={({ pressed }) => [styles.info, pressed && styles.pressed]}
      >
        <View style={styles.iconWrap}>
          <VehicleIcon
            variant={vehicle.vehicleType === 'motorcycle' ? 'motorcycle' : 'car'}
            size={34}
          />
        </View>
        <View style={styles.infoText}>
          <View style={styles.titleRow}>
            <ThemedText type="default" style={styles.title} numberOfLines={1}>
              {vehicle.make} {vehicle.model}
            </ThemedText>
            {active ? (
              <View style={styles.badge}>
                <ThemedText type="smallBold" style={styles.badgeText}>
                  {t('vehicles.active').toUpperCase()}
                </ThemedText>
              </View>
            ) : null}
          </View>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {t(`vehicles.${vehicle.vehicleType}`)} · {vehicle.year}
            {vehicle.engine ? ` · ${vehicle.engine}` : ''} ·{' '}
            {t(`vehicles.fuels.${vehicle.fuelType}`)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {formatDistance(vehicle.odometerKm, vehicle.preferredDistanceUnit, language)}
          </ThemedText>
        </View>
      </Pressable>
      {onToggleActive ? (
        <Pressable
          onPress={onToggleActive}
          accessibilityRole="button"
          accessibilityState={{ selected: active }}
          style={({ pressed }) => [styles.setActive, pressed && styles.setActivePressed]}
        >
          <ThemedText type="smallBold" style={styles.setActiveText}>
            {t(active ? 'vehicles.unsetActive' : 'vehicles.setActive')}
          </ThemedText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.two,
    ...Shadows.card,
  },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MinTouchTarget,
  },
  pressed: {
    opacity: 0.65,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.petroleum}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoText: {
    flex: 1,
    gap: Spacing.half,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  title: {
    flexShrink: 1,
    fontWeight: 700,
    color: MotorColors.text,
  },
  badge: {
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  badgeText: {
    color: MotorColors.action,
    fontSize: 12,
    letterSpacing: 0.5,
  },
  setActive: {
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
});
