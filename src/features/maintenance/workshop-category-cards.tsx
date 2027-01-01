import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ChevronIcon } from '@/components/secondary-icons';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { partComponentsIcon } from '@/features/maintenance/part-components';
import { workshopRecordTitle } from '@/features/maintenance/record-titles';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import type { WorkshopSpendBreakdown } from '@/features/maintenance/workshop-spend';
import { formatDistance } from '@/features/vehicles/units';
import type { Vehicle } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';
import { useCurrency } from '@/lib/currency';
import { formatCalendarDate, formatCurrency, formatMonthName } from '@/lib/format';

export interface WorkshopSpendCardProps {
  /** Records already filtered to `serviceLocation === 'workshop'`. */
  records: MaintenanceRecord[];
  language: AppLanguage;
  /** Current calendar year, e.g. 2026 — drives the annual breakdown line. */
  year: number;
}

/**
 * "Gasto en talleres" hero card for the Taller screen — garage icon in a
 * mint badge, the summed cost of every workshop record (global currency
 * from settings), the job count and the same-year subtotal, per the
 * approved mockup. Records without a cost simply add 0 — they still count
 * as jobs.
 */
export function WorkshopSpendCard({ records, language, year }: WorkshopSpendCardProps) {
  const { t } = useTranslation();
  const currency = useCurrency();

  const total = records.reduce((sum, record) => sum + (record.cost ?? 0), 0);
  const yearTotal = records
    .filter((record) => record.performedAt.startsWith(String(year)))
    .reduce((sum, record) => sum + (record.cost ?? 0), 0);

  return (
    <View style={styles.card}>
      <View style={styles.heroRow}>
        <View style={styles.heroBadge}>
          <AppIcon name="workshop" size={52} color={MotorColors.actionDark} />
        </View>
        <View style={styles.heroText}>
          <ThemedText type="smallBold" style={styles.spendTitle}>
            {t('maintenance.workshopSpendTitle')}
          </ThemedText>
          <ThemedText type="default" style={styles.spendAmount} numberOfLines={1}>
            {formatCurrency(total, currency, language)}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('maintenance.workshopJobs', { count: records.length })}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary">
            {t('maintenance.workshopSpendThisYear', {
              amount: formatCurrency(yearTotal, currency, language),
              year,
            })}
          </ThemedText>
        </View>
      </View>
    </View>
  );
}

/** Which Taller listing is showing — the annual breakdown or the flat history. */
export type WorkshopView = 'years' | 'history';

export interface WorkshopViewToggleProps {
  view: WorkshopView;
  onChange: (view: WorkshopView) => void;
}

/**
 * Segmented toggle switching the Taller listing between the annual
 * breakdown ("Por año") and the flat history ("Historial").
 */
export function WorkshopViewToggle({ view, onChange }: WorkshopViewToggleProps) {
  const { t } = useTranslation();
  const options: { key: WorkshopView; label: string }[] = [
    { key: 'history', label: t('maintenance.workshopViewHistory') },
    { key: 'years', label: t('maintenance.workshopSpendByYear') },
  ];
  return (
    <View style={styles.toggleRow}>
      {options.map((option) => {
        const active = view === option.key;
        return (
          <Pressable
            key={option.key}
            onPress={() => onChange(option.key)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.toggleOption,
              active && styles.toggleOptionActive,
              pressed && styles.pressed,
            ]}
          >
            <ThemedText
              type="smallBold"
              style={[styles.toggleOptionText, active && styles.toggleOptionTextActive]}
            >
              {option.label}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

export interface WorkshopSpendByYearProps {
  breakdown: WorkshopSpendBreakdown;
  language: AppLanguage;
  onOpenRecord: (recordId: number) => void;
}

/**
 * "Por año" listing — years newest-first, each expanding into its monthly
 * breakdown (proportional teal bars) with the month's jobs listed
 * underneath, tappable into the original record detail. The most recent
 * year starts expanded; every other year stays collapsed until tapped.
 */
export function WorkshopSpendByYear({
  breakdown,
  language,
  onOpenRecord,
}: WorkshopSpendByYearProps) {
  const { t } = useTranslation();
  const currency = useCurrency();

  /* Explicit expand/collapse choices per year — untouched years default to
   * "only the most recent expanded". */
  const [toggledYears, setToggledYears] = useState<Record<number, boolean>>({});
  const isExpanded = (year: number, index: number) => toggledYears[year] ?? index === 0;
  const toggleYear = (year: number, index: number) =>
    setToggledYears((current) => ({ ...current, [year]: !isExpanded(year, index) }));

  return (
    <>
      {breakdown.years.map((entry, index) => {
        const expanded = isExpanded(entry.year, index);
        const maxMonthTotal = Math.max(...entry.months.map((m) => m.total));
        return (
          <View key={entry.year} style={styles.card}>
            <Pressable
              onPress={() => toggleYear(entry.year, index)}
              accessibilityRole="button"
              accessibilityState={{ expanded }}
              accessibilityLabel={`${entry.year}`}
              style={({ pressed }) => [styles.yearRow, pressed && styles.pressed]}
            >
              <AppIcon name="calendarBold" size={34} color={MotorColors.actionDark} />
              <View style={styles.yearText}>
                <ThemedText type="smallBold" style={styles.yearLabel}>
                  {entry.year}
                </ThemedText>
                <ThemedText type="small" themeColor="textSecondary">
                  {t('maintenance.workshopJobsCount', { count: entry.jobs })}
                </ThemedText>
              </View>
              <ThemedText type="smallBold" style={styles.yearAmount} numberOfLines={1}>
                {formatCurrency(entry.total, currency, language)}
              </ThemedText>
              <View style={expanded ? styles.chevronUp : undefined}>
                <ChevronIcon size={20} color={MotorColors.textSecondary} />
              </View>
            </Pressable>
            {expanded ? (
              <View style={styles.monthsSection}>
                {entry.months.map((month) => (
                  <View key={month.month} style={styles.monthBlock}>
                    <View style={styles.monthRow}>
                      <ThemedText type="smallBold" style={styles.monthName}>
                        {formatMonthName(month.month, language)}
                      </ThemedText>
                      <ThemedText type="small" style={styles.monthAmount}>
                        {formatCurrency(month.total, currency, language)}
                      </ThemedText>
                    </View>
                    <View style={styles.monthBarTrack}>
                      <View
                        style={[
                          styles.monthBarFill,
                          { flex: maxMonthTotal > 0 ? month.total / maxMonthTotal : 0 },
                        ]}
                      />
                      <View
                        style={{
                          flex: maxMonthTotal > 0 ? 1 - month.total / maxMonthTotal : 1,
                        }}
                      />
                    </View>
                    {month.records.map((job) => (
                      <Pressable
                        key={job.id}
                        onPress={() => onOpenRecord(job.id)}
                        accessibilityRole="button"
                        style={({ pressed }) => [styles.jobRow, pressed && styles.pressed]}
                      >
                        <View style={styles.jobBadge}>
                          <AppIcon
                            name={workshopRowIcon(job)}
                            size={24}
                            color={
                              job.category === 'oil' ? MotorColors.warning : MotorColors.actionDark
                            }
                          />
                        </View>
                        <View style={styles.jobInfo}>
                          <ThemedText type="smallBold" style={styles.jobTitle} numberOfLines={2}>
                            {workshopRecordTitle(job, t)}
                          </ThemedText>
                          <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                            {formatCalendarDate(job.performedAt, language)}
                          </ThemedText>
                        </View>
                        {job.cost !== null ? (
                          <ThemedText type="small" style={styles.jobCost}>
                            {formatCurrency(job.cost, currency, language)}
                          </ThemedText>
                        ) : null}
                        <ChevronIcon size={16} color={MotorColors.textSecondary} />
                      </Pressable>
                    ))}
                  </View>
                ))}
              </View>
            ) : null}
          </View>
        );
      })}
    </>
  );
}

/** Row icon = the record's own category icon — Taller mixes every category. */
export function workshopRowIcon(record: MaintenanceRecord): AppIconName {
  switch (record.category) {
    case 'oil':
      return 'oil';
    case 'brakes':
      return 'brakes';
    case 'tires':
      return 'tires';
    case 'parts':
      return partComponentsIcon(record.parts?.components);
    default:
      return 'workshop';
  }
}

interface WorkshopRecordRowProps {
  record: MaintenanceRecord;
  vehicle: Vehicle;
  language: AppLanguage;
  last: boolean;
  onPress: () => void;
}

/**
 * One Taller row inside the history card — the record's own category icon
 * in a mint badge, the derived title (or the quick form's description),
 * date · odometer meta and a provider · cost line. No "En taller" pill:
 * every row here is already a workshop job. Opens the record's original
 * detail — Taller never creates a shadow copy.
 */
function WorkshopRecordRow({ record, vehicle, language, last, onPress }: WorkshopRecordRowProps) {
  const { t } = useTranslation();
  const currency = useCurrency();

  const meta = [
    formatCalendarDate(record.performedAt, language),
    record.odometerKm !== null
      ? formatDistance(record.odometerKm, vehicle.preferredDistanceUnit, language)
      : null,
  ]
    .filter((part): part is string => part !== null)
    .join(' · ');

  const costLabel = record.cost !== null ? formatCurrency(record.cost, currency, language) : null;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, !last && styles.rowDivider, pressed && styles.pressed]}
    >
      <View style={styles.rowBadge}>
        <AppIcon
          name={workshopRowIcon(record)}
          size={36}
          color={record.category === 'oil' ? MotorColors.warning : MotorColors.actionDark}
        />
      </View>
      <View style={styles.rowInfo}>
        <ThemedText type="smallBold" style={styles.rowTitle} numberOfLines={2}>
          {workshopRecordTitle(record, t)}
        </ThemedText>
        <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
          {meta}
        </ThemedText>
        {record.provider !== null || costLabel !== null ? (
          <View style={styles.providerCostRow}>
            {record.provider !== null ? (
              <ThemedText type="small" themeColor="textSecondary" numberOfLines={1}>
                {record.provider}
              </ThemedText>
            ) : null}
            {record.provider !== null && costLabel !== null ? (
              <ThemedText type="small" themeColor="textSecondary">
                {' · '}
              </ThemedText>
            ) : null}
            {costLabel !== null ? (
              <ThemedText type="smallBold" style={styles.rowCost} numberOfLines={1}>
                {costLabel}
              </ThemedText>
            ) : null}
          </View>
        ) : null}
      </View>
      <ChevronIcon size={20} color={MotorColors.textSecondary} />
    </Pressable>
  );
}

export interface WorkshopHistoryCardProps {
  /** Records already filtered to `serviceLocation === 'workshop'`, newest first. */
  records: MaintenanceRecord[];
  vehicle: Vehicle;
  language: AppLanguage;
  onOpenRecord: (recordId: number) => void;
  onRegister: () => void;
}

/**
 * "Historial de taller" card — every record done at a workshop (any
 * category), newest first, hairline-divided rows with chevrons. The
 * integrated empty state explains how records land here ("En taller") and
 * offers the quick registration CTA.
 */
export function WorkshopHistoryCard({
  records,
  vehicle,
  language,
  onOpenRecord,
  onRegister,
}: WorkshopHistoryCardProps) {
  const { t } = useTranslation();

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppIcon name="history" size={30} color={MotorColors.petroleum} />
        <ThemedText type="smallBold" style={styles.cardHeading}>
          {t('maintenance.workshopHistoryTitle')}
        </ThemedText>
      </View>
      {records.length === 0 ? (
        <View style={styles.empty}>
          <View style={styles.emptyBadge}>
            <AppIcon name="workshop" size={40} color={MotorColors.actionDark} />
          </View>
          <ThemedText type="smallBold" style={styles.emptyTitle}>
            {t('maintenance.noWorkshopRecords')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.emptyHint}>
            {t('maintenance.noWorkshopRecordsHint')}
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
          <WorkshopRecordRow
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
  spendTitle: {
    color: MotorColors.text,
    fontSize: 20,
  },
  spendAmount: {
    color: MotorColors.text,
    fontSize: 30,
    fontWeight: 700,
    marginTop: Spacing.two,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  toggleRow: {
    flexDirection: 'row',
    gap: Spacing.one,
    padding: Spacing.one,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
  },
  toggleOption: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
  },
  toggleOptionActive: {
    backgroundColor: MotorColors.action,
  },
  toggleOptionText: {
    color: MotorColors.textSecondary,
  },
  toggleOptionTextActive: {
    color: MotorColors.surface,
  },
  yearRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.three,
    minHeight: MinTouchTarget,
  },
  yearText: {
    flex: 1,
    gap: Spacing.half,
  },
  yearLabel: {
    color: MotorColors.text,
    fontSize: 20,
  },
  yearAmount: {
    color: MotorColors.text,
    fontSize: 20,
  },
  /* ChevronIcon is right-pointing by design; -90° turns it into "up" for
   * the expanded year, the bare one stays "right" when collapsed. */
  chevronUp: {
    transform: [{ rotate: '-90deg' }],
  },
  monthsSection: {
    borderTopWidth: 1,
    borderTopColor: MotorColors.border,
    paddingTop: Spacing.three,
    gap: Spacing.three,
  },
  monthBlock: {
    gap: Spacing.one,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  monthName: {
    color: MotorColors.text,
    fontSize: 16,
  },
  monthAmount: {
    color: MotorColors.text,
    fontSize: 16,
  },
  monthBarTrack: {
    height: 6,
    borderRadius: 3,
    flexDirection: 'row',
    backgroundColor: `${MotorColors.action}1A`,
    overflow: 'hidden',
  },
  monthBarFill: {
    backgroundColor: MotorColors.action,
    borderRadius: 3,
  },
  jobRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    marginLeft: Spacing.two,
  },
  jobBadge: {
    width: 38,
    height: 38,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.action}1F`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  jobInfo: {
    flex: 1,
    gap: 2,
  },
  jobTitle: {
    color: MotorColors.text,
    fontSize: 14,
  },
  jobCost: {
    color: MotorColors.text,
    fontSize: 14,
  },
  cardHeading: {
    color: MotorColors.text,
    fontSize: 20,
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
  providerCostRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  rowCost: {
    color: MotorColors.text,
  },
  primaryButtonText: {
    color: MotorColors.surface,
  },
  pressed: {
    opacity: 0.65,
  },
  empty: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.two,
  },
  emptyBadge: {
    width: 72,
    height: 72,
    borderRadius: Radii.card,
    backgroundColor: `${MotorColors.action}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.one,
  },
  emptyTitle: {
    color: MotorColors.text,
    textAlign: 'center',
  },
  emptyHint: {
    textAlign: 'center',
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
