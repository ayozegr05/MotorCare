import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { WrenchIcon } from '@/components/nav-icons';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate, formatCurrency, formatLiters } from '@/lib/format';

export interface MaintenanceRecordCardProps {
  record: MaintenanceRecord;
  /** Owning vehicle — provides the preferred unit for the odometer line. */
  vehicle: Vehicle;
  /** When set, the card opens the record detail. */
  onPress?: () => void;
}

/** Read-only summary card for one maintenance record. */
export function MaintenanceRecordCard({ record, vehicle, onPress }: MaintenanceRecordCardProps) {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;

  const details = [
    formatCalendarDate(record.performedAt, language),
    record.odometerKm !== null
      ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
      : null,
    record.cost !== null ? formatCurrency(record.cost, 'EUR', language) : null,
    record.provider,
    record.oil?.oilType ?? null,
    record.oil?.liters !== null && record.oil?.liters !== undefined
      ? formatLiters(record.oil.liters, language)
      : null,
  ]
    .filter((part): part is string => part !== null && part !== '')
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={styles.iconWrap}>
        <WrenchIcon size={26} color={MotorColors.petroleum} />
      </View>
      <View style={styles.info}>
        <ThemedText type="default" style={styles.title} numberOfLines={1}>
          {t(`maintenance.categories.${record.category}`)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
          {details}
        </ThemedText>
        {record.notes ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {record.notes}
          </ThemedText>
        ) : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    ...Shadows.card,
  },
  iconWrap: {
    width: 56,
    height: 56,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.petroleum}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: {
    flex: 1,
    gap: Spacing.half,
  },
  title: {
    fontWeight: 700,
    color: MotorColors.text,
  },
  pressed: {
    opacity: 0.85,
  },
});
