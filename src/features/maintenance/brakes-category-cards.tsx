import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ChevronIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { brakeRecordTitle } from '@/features/maintenance/record-titles';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate } from '@/lib/format';

export interface BrakesVehicleCardProps {
  vehicle: Vehicle;
  onRegister: () => void;
}

/**
 * "Frenos del vehículo" hero card for the brakes category screen — big
 * brakes icon inside a mint badge, the system subtitle and the teal
 * "Registrar mantenimiento" CTA, per the approved mockup. No intervals
 * exist for brakes yet, so there is no schedule section.
 */
export function BrakesVehicleCard({ vehicle: _vehicle, onRegister }: BrakesVehicleCardProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.card}>
      <View style={styles.heroRow}>
        <View style={styles.heroBadge}>
          <AppIcon name="brakes" size={56} color={MotorColors.actionDark} />
        </View>
        <View style={styles.heroText}>
          <ThemedText type="smallBold" style={styles.cardHeading}>
            {t('maintenance.vehicleBrakesTitle')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('maintenance.vehicleBrakesSubtitle')}
          </ThemedText>
        </View>
      </View>
      <Pressable
        onPress={onRegister}
        accessibilityRole="button"
        style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
      >
        <ThemedText type="smallBold" style={styles.primaryButtonText}>
          {t('maintenance.registerMaintenance')}
        </ThemedText>
      </Pressable>
    </View>
  );
}

interface BrakesRecordRowProps {
  record: MaintenanceRecord;
  vehicle: Vehicle;
  language: AppLanguage;
  last: boolean;
  onPress: () => void;
}

/**
 * One brakes row inside the history card — mint badge, derived work title
 * ("Cambio de pastillas"…), date · odometer meta and a brief description
 * derived from the structured data (works · axle). Cost, provider and notes
 * stay in the detail screen.
 */
function BrakesRecordRow({ record, vehicle, language, last, onPress }: BrakesRecordRowProps) {
  const { t } = useTranslation();

  const meta = [
    formatCalendarDate(record.performedAt, language),
    record.odometerKm !== null
      ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  const description = record.brakes
    ? [
        ...record.brakes.work.map((work) => t(`maintenance.brakeWorks.${work}`)),
        record.brakes.axle !== null ? t(`maintenance.brakeAxles.${record.brakes.axle}`) : null,
      ]
        .filter((part): part is string => part !== null)
        .join(' · ')
    : '';

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}
    >
      <View style={styles.rowBadge}>
        <AppIcon name="brakes" size={48} color={MotorColors.actionDark} />
      </View>
      <View style={styles.rowInfo}>
        <ThemedText type="smallBold" style={styles.rowTitle} numberOfLines={2}>
          {brakeRecordTitle(record.brakes?.work, t)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {meta}
        </ThemedText>
        {description ? (
          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
            {description}
          </ThemedText>
        ) : null}
      </View>
      <ChevronIcon size={20} color={MotorColors.textSecondary} />
    </Pressable>
  );
}

export interface BrakesHistoryCardProps {
  records: MaintenanceRecord[];
  vehicle: Vehicle;
  language: AppLanguage;
  onOpenRecord: (recordId: number) => void;
  onRegister: () => void;
}

/**
 * "Historial de frenos" card — the brakes rows live inside the white card
 * separated by hairline dividers, newest first, with a chevron per row and
 * an integrated empty state whose CTA registers the first record.
 */
export function BrakesHistoryCard({
  records,
  vehicle,
  language,
  onOpenRecord,
  onRegister,
}: BrakesHistoryCardProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppIcon name="history" size={30} color={MotorColors.petroleum} />
        <ThemedText type="smallBold" style={styles.cardHeading}>
          {t('maintenance.brakesHistoryTitle')}
        </ThemedText>
      </View>
      {records.length === 0 ? (
        <View style={styles.empty}>
          <ThemedText type="small" themeColor="textSecondary">
            {t('maintenance.noBrakesRecords')}
          </ThemedText>
          <Pressable
            onPress={onRegister}
            accessibilityRole="button"
            style={({ pressed }) => [styles.emptyCta, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.primaryButtonText}>
              {t('maintenance.registerMaintenance')}
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        records.map((record, index) => (
          <BrakesRecordRow
            key={record.id}
            record={record}
            vehicle={vehicle}
            language={language}
            last={index === records.length - 1}
            onPress={() => onOpenRecord(record.id)}
          />
        ))
      )}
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
    gap: Spacing.three,
    ...Shadows.card,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
  },
  heroBadge: {
    width: 76,
    height: 76,
    borderRadius: Radii.card,
    backgroundColor: `${MotorColors.action}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroText: {
    flex: 1,
    gap: Spacing.half,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardHeading: {
    color: MotorColors.text,
    fontSize: 20,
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
    opacity: 0.65,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    paddingVertical: Spacing.two,
  },
  rowDivider: {
    borderBottomWidth: 1,
    borderBottomColor: MotorColors.border,
  },
  rowBadge: {
    width: 52,
    height: 52,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowInfo: {
    flex: 1,
    gap: Spacing.half,
  },
  rowTitle: {
    color: MotorColors.text,
    fontSize: 17,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  emptyCta: {
    backgroundColor: MotorColors.action,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    minHeight: MinTouchTarget,
    alignSelf: 'stretch',
  },
});
