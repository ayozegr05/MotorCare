import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { recordBucket, type RecordBucket } from '@/features/maintenance/record-filter';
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

/** Bucket → approved primary icon, same map as the vehicle detail rows. */
const BUCKET_ICONS: Partial<Record<RecordBucket, AppIconName>> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'gear',
  workshop: 'workshop',
  inspection: 'workshop',
};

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
      {BUCKET_ICONS[recordBucket(record)] ? (
        <AppIcon name={BUCKET_ICONS[recordBucket(record)]!} size={36} />
      ) : (
        <AppIcon name="wrench" size={36} />
      )}
      <View style={styles.info}>
        <ThemedText type="default" style={styles.title} numberOfLines={1}>
          {t(`maintenance.categories.${recordBucket(record)}`)}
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
  info: {
    flex: 1,
    gap: Spacing.half,
  },
  title: {
    fontWeight: 700,
    color: MotorColors.text,
  },
  pressed: {
    opacity: 0.65,
  },
});
