import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ChevronIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import type { OilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import type { OilSchedule } from '@/features/maintenance/oil-schedule';
import { oilFilterIncluded, type MaintenanceRecord } from '@/features/maintenance/types';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate } from '@/lib/format';

export interface OilVehicleCardProps {
  vehicle: Vehicle;
  config: OilMaintenanceConfig | null;
  /** Computed schedule; null while the inputs are unavailable. */
  schedule: OilSchedule | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  language: AppLanguage;
  onRegisterChange: () => void;
}

/**
 * "Aceite del vehículo" summary card for the oil category screen — oil type
 * and change interval side by side, the absolute next-change chip and the
 * "Registrar cambio" CTA, per the approved category mockup. Honest states:
 * no config shows the unconfigured line and no invented targets.
 */
export function OilVehicleCard({
  vehicle,
  config,
  schedule,
  loading,
  error,
  onRetry,
  language,
  onRegisterChange,
}: OilVehicleCardProps) {
  const { t } = useTranslation();

  const kmCriterion = schedule?.oilChangeKm;
  const nextTarget =
    kmCriterion?.status === 'ok' && kmCriterion.targetKm !== undefined
      ? t('maintenance.nextChangeAtKm', {
          value: formatDistance(kmCriterion.targetKm, vehicle.preferredDistanceUnit, language),
        })
      : null;
  const due = kmCriterion?.status === 'due';

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppIcon name="oil" size={56} color={MotorColors.petroleum} />
        <ThemedText type="smallBold" style={styles.cardHeading}>
          {t('maintenance.vehicleOilTitle')}
        </ThemedText>
      </View>
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={MotorColors.action} size="small" />
          <ThemedText type="small" themeColor="textSecondary">
            {t('states.loading')}
          </ThemedText>
        </View>
      ) : error ? (
        <View style={styles.loading}>
          <ThemedText type="small" style={styles.errorText}>
            {t('maintenance.intervalsLoadError')}
          </ThemedText>
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.primaryButtonText}>
              {t('common.retry')}
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        <>
          {config?.oilType || config?.oilChangeKm ? (
            <View style={styles.infoRow}>
              <View style={styles.infoCol}>
                {config?.oilType ? (
                  <>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('maintenance.oilTypeLabel')}
                    </ThemedText>
                    <ThemedText type="default" style={styles.infoValue} numberOfLines={1}>
                      {config.oilType}
                    </ThemedText>
                  </>
                ) : (
                  <View style={styles.infoMissing}>
                    <ThemedText type="small" themeColor="textSecondary">
                      {t('maintenance.oilTypeLabel')}
                    </ThemedText>
                    <ThemedText type="default" style={styles.infoValue} numberOfLines={1}>
                      {'—'}
                    </ThemedText>
                  </View>
                )}
              </View>
              <View style={styles.infoDivider} />
              <View style={styles.infoCol}>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('maintenance.changeInterval')}
                </ThemedText>
                <ThemedText type="default" style={styles.infoValue} numberOfLines={1}>
                  {config?.oilChangeKm
                    ? t('maintenance.oilChangeEvery', {
                        value: formatDistance(
                          config.oilChangeKm,
                          vehicle.preferredDistanceUnit,
                          language,
                        ),
                      })
                    : '—'}
                </ThemedText>
              </View>
            </View>
          ) : (
            <ThemedText type="small" themeColor="textSecondary">
              {t('maintenance.scheduleNotConfigured')}
            </ThemedText>
          )}
          {nextTarget ? (
            <View style={styles.nextChip}>
              <ThemedText type="smallBold" style={styles.nextChipText}>
                {nextTarget}
              </ThemedText>
            </View>
          ) : null}
          {due ? (
            <View style={styles.dueChip}>
              <ThemedText type="smallBold" style={styles.dueChipText}>
                {t('maintenance.statusDue')}
              </ThemedText>
            </View>
          ) : null}
          <Pressable
            onPress={onRegisterChange}
            accessibilityRole="button"
            accessibilityLabel={t('maintenance.registerChange')}
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.primaryButtonText}>
              {t('maintenance.registerChange')}
            </ThemedText>
          </Pressable>
        </>
      )}
    </View>
  );
}

interface OilRecordRowProps {
  record: MaintenanceRecord;
  vehicle: Vehicle;
  language: AppLanguage;
  last: boolean;
  onPress: () => void;
}

/**
 * One oil-change row inside the history card — mint badge, "Cambio de
 * aceite" title, date · odometer meta and the filter pill. The whole row
 * opens the record detail; cost/provider/liters/notes live there.
 */
function OilRecordRow({ record, vehicle, language, last, onPress }: OilRecordRowProps) {
  const { t } = useTranslation();

  const meta = [
    formatCalendarDate(record.performedAt, language),
    record.odometerKm !== null
      ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}
    >
      <View style={styles.rowBadge}>
        {/* The oil-can art keeps its amber accent inside the mint badge. */}
        <AppIcon name="oil" size={48} color={MotorColors.warning} />
      </View>
      <View style={styles.rowInfo}>
        <ThemedText type="smallBold" style={styles.rowTitle} numberOfLines={1}>
          {t('maintenance.sectionOil')}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {meta}
        </ThemedText>
        {oilFilterIncluded(record.oil) ? (
          <View style={styles.filterPill}>
            <ThemedText type="smallBold" style={styles.filterPillText} numberOfLines={1}>
              {t('maintenance.filterIncludedPill')}
            </ThemedText>
          </View>
        ) : null}
      </View>
      <ChevronIcon size={20} color={MotorColors.textSecondary} />
    </Pressable>
  );
}

export interface OilHistoryCardProps {
  records: MaintenanceRecord[];
  vehicle: Vehicle;
  language: AppLanguage;
  onOpenRecord: (recordId: number) => void;
}

/**
 * "Historial de aceite" card — the oil-change rows live inside the white
 * card separated by hairline dividers, per the approved category mockup.
 * Rows are summary-only; the full record lives in the detail screen.
 */
export function OilHistoryCard({ records, vehicle, language, onOpenRecord }: OilHistoryCardProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppIcon name="history" size={30} color={MotorColors.petroleum} />
        <ThemedText type="smallBold" style={styles.cardHeading}>
          {t('maintenance.oilHistoryTitle')}
        </ThemedText>
      </View>
      {records.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('maintenance.noRecordsInCategory')}
        </ThemedText>
      ) : (
        records.map((record, index) => (
          <OilRecordRow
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
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  cardHeading: {
    color: MotorColors.text,
    fontSize: 20,
  },
  loading: {
    gap: Spacing.two,
  },
  errorText: {
    color: MotorColors.error,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: Spacing.three,
  },
  infoCol: {
    flex: 1,
    gap: Spacing.half,
  },
  infoMissing: {
    alignItems: 'center',
    alignSelf: 'flex-start',
  },
  infoDivider: {
    width: 1,
    backgroundColor: MotorColors.border,
  },
  infoValue: {
    fontWeight: '700',
    color: MotorColors.text,
  },
  nextChip: {
    backgroundColor: `${MotorColors.warning}26`,
    borderRadius: Radii.medium,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  nextChipText: {
    color: MotorColors.warning,
    fontSize: 16,
  },
  dueChip: {
    backgroundColor: MotorColors.errorSurface,
    borderRadius: Radii.medium,
    alignItems: 'center',
    paddingVertical: Spacing.two,
    paddingHorizontal: Spacing.three,
  },
  dueChipText: {
    color: MotorColors.error,
  },
  primaryButton: {
    backgroundColor: MotorColors.action,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    minHeight: MinTouchTarget,
  },
  retryButton: {
    backgroundColor: MotorColors.action,
    borderRadius: Radii.medium,
    alignSelf: 'flex-start',
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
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
  filterPill: {
    alignSelf: 'flex-start',
    backgroundColor: `${MotorColors.action}1F`,
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
    marginTop: Spacing.half,
  },
  filterPillText: {
    color: MotorColors.action,
    fontSize: 12,
  },
});
