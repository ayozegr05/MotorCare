import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ChevronIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { recordBucket, type RecordBucket } from '@/features/maintenance/record-filter';
import {
  brakeRecordTitle,
  partRecordTitle,
  tireRecordTitle,
} from '@/features/maintenance/record-titles';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';
import { useCurrency } from '@/lib/currency';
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
  parts: 'partGeneric',
  workshop: 'workshop',
  inspection: 'workshop',
};

/**
 * Read-only summary card for one maintenance record — icon on a mint badge,
 * vertical divider, bold title, date/odometer meta and a forward chevron,
 * per the approved global-maintenance mockup.
 */
export function MaintenanceRecordCard({ record, vehicle, onPress }: MaintenanceRecordCardProps) {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const currency = useCurrency();

  const bucket = recordBucket(record);
  const iconName = BUCKET_ICONS[bucket] ?? 'wrench';

  /* Derived title when the record carries structured details — the Taller
   * view lists records from every category, so each row must name the
   * actual job ("Cambio de pastillas", "Cambio de batería"), not just the
   * bucket it was found under. */
  const title =
    record.category === 'brakes'
      ? brakeRecordTitle(record.brakes?.work, t)
      : record.category === 'tires'
        ? tireRecordTitle(record.tires?.work, t)
        : record.category === 'parts'
          ? partRecordTitle(record.parts, t)
          : t(`maintenance.categories.${record.category}`);

  const dateLabel = formatCalendarDate(record.performedAt, language);
  const odometerLabel =
    record.odometerKm !== null
      ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
      : null;

  const extras = [
    record.cost !== null ? formatCurrency(record.cost, currency, language) : null,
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
      <View style={styles.iconBadge}>
        {/* The oil-can art keeps its amber accent inside the mint badge. */}
        <AppIcon
          name={iconName}
          size={30}
          color={bucket === 'oil' ? MotorColors.warning : MotorColors.petroleum}
        />
      </View>
      <View style={styles.divider} />
      <View style={styles.info}>
        <ThemedText type="default" style={styles.title} numberOfLines={1}>
          {title}
        </ThemedText>
        <View style={styles.metaRow}>
          <AppIcon name="calendar" size={14} color={MotorColors.textSecondary} />
          <ThemedText type="small" themeColor="textSecondary">
            {dateLabel}
          </ThemedText>
          {odometerLabel ? (
            <>
              <View style={styles.metaDivider} />
              <AppIcon name="odometer" size={14} color={MotorColors.textSecondary} />
              <ThemedText type="small" themeColor="textSecondary">
                {odometerLabel}
              </ThemedText>
            </>
          ) : null}
        </View>
        {extras ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {extras}
          </ThemedText>
        ) : null}
        {record.notes ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={2}>
            {record.notes}
          </ThemedText>
        ) : null}
      </View>
      {onPress ? <ChevronIcon size={20} color={MotorColors.textSecondary} /> : null}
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
  iconBadge: {
    width: 52,
    height: 52,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  divider: {
    alignSelf: 'stretch',
    width: 1,
    backgroundColor: MotorColors.border,
  },
  info: {
    flex: 1,
    gap: Spacing.half,
  },
  title: {
    fontWeight: 700,
    color: MotorColors.text,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
  },
  metaDivider: {
    width: 1,
    height: 12,
    backgroundColor: MotorColors.border,
    marginHorizontal: Spacing.one,
  },
  pressed: {
    opacity: 0.65,
  },
});
