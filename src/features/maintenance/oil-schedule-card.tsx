import type { ReactNode } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import type { OilMaintenanceConfig } from '@/features/maintenance/oil-intervals';
import type { OilCriterion, OilSchedule } from '@/features/maintenance/oil-schedule';
import type { Vehicle } from '@/features/vehicles/types';
import { formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate, localCalendarDate } from '@/lib/format';

export interface OilScheduleCardProps {
  vehicle: Vehicle;
  /** Computed schedule; null while the inputs are unavailable. */
  schedule: OilSchedule | null;
  loading: boolean;
  error: boolean;
  onRetry: () => void;
  language: AppLanguage;
  /** Optional footer (e.g. the "Registrar cambio" button). */
  footer?: ReactNode;
  /**
   * Interval config — required by the `featured` variant to render the
   * "Intervalo configurado" line of the approved detail mockup.
   */
  config?: OilMaintenanceConfig | null;
  /**
   * `rows` (default) lists every configured criterion; `featured` reproduces
   * the approved vehicle-detail mockup: calendar title, hero item with a
   * remaining-distance pill and the configured-interval line.
   */
  variant?: 'rows' | 'featured';
  /** Injected `YYYY-MM-DD` for remaining-day math; defaults to local today. */
  today?: string;
  /**
   * i18n key for the km hero target in `featured` variant — defaults to the
   * neutral `nextAtKm`. The global maintenance mockup wants the explicit
   * "Próximo cambio a los …" phrasing for the oil-change hero.
   */
  nextKmLabelKey?: string;
}

const CRITERIA = [
  ['oilChangeKm', 'maintenance.scheduleOilChangeKm'],
  ['oilChangeDays', 'maintenance.scheduleOilChangeDays'],
  ['levelCheckKm', 'maintenance.scheduleLevelCheckKm'],
  ['levelCheckDays', 'maintenance.scheduleLevelCheckDays'],
] as const;

/** Hero priority and interval source per criterion for the featured card. */
const FEATURED = [
  {
    key: 'oilChangeKm',
    intervalKey: 'oilChangeKm',
    unit: 'km',
    labelKey: 'maintenance.sectionOil',
  },
  {
    key: 'oilChangeDays',
    intervalKey: 'oilChangeDays',
    unit: 'days',
    labelKey: 'maintenance.sectionOil',
  },
  {
    key: 'levelCheckKm',
    intervalKey: 'levelCheckKm',
    unit: 'km',
    labelKey: 'maintenance.levelCheck',
  },
  {
    key: 'levelCheckDays',
    intervalKey: 'levelCheckDays',
    unit: 'days',
    labelKey: 'maintenance.levelCheck',
  },
] as const;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Whole days between two `YYYY-MM-DD` calendar dates, UTC math only. */
function calendarDayDiff(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.slice(0, 10).split('-').map(Number);
  const [ty, tm, td] = toIso.slice(0, 10).split('-').map(Number);
  return Math.round((Date.UTC(ty, tm - 1, td) - Date.UTC(fy, fm - 1, fd)) / DAY_MS);
}

/**
 * "Próximo mantenimiento" card — shows only configured criteria and honest
 * states; never invents targets without a recorded baseline. Shared by the
 * vehicle detail and the global maintenance screen.
 */
export function OilScheduleCard({
  vehicle,
  schedule,
  loading,
  error,
  onRetry,
  language,
  footer,
  config,
  variant = 'rows',
  today = localCalendarDate(),
  nextKmLabelKey = 'maintenance.nextAtKm',
}: OilScheduleCardProps) {
  const { t } = useTranslation();

  const criterionValue = (criterion: OilCriterion): string => {
    if (criterion.targetKm !== undefined) {
      return formatDistance(criterion.targetKm, vehicle.preferredDistanceUnit, language);
    }
    if (criterion.targetDate !== undefined) {
      return formatCalendarDate(criterion.targetDate, language);
    }
    return '—';
  };

  const rows = schedule
    ? CRITERIA.map(([key, labelKey]) => ({
        key,
        label: t(labelKey),
        criterion: schedule[key],
      })).filter((row) => row.criterion.status !== 'unconfigured')
    : [];

  // Featured variant (vehicle detail mockup): the first configured criterion
  // in priority order becomes the hero item; the card stays compact and shows
  // no other criteria — they remain visible in the global maintenance screen.
  const featured = FEATURED.map((entry) => ({
    ...entry,
    criterion: schedule?.[entry.key],
    interval: config?.[entry.intervalKey] ?? null,
  }));
  const hero = featured.find(
    (entry) => entry.criterion && entry.criterion.status !== 'unconfigured',
  );

  // Km criteria show the absolute target odometer ("A los 175.400 km") — the
  // app never syncs with the car, so a live "km remaining" would be wrong.
  // Date criteria keep a real countdown: days pass whether or not the user
  // updates the odometer.
  const isLevelHero = hero?.labelKey === 'maintenance.levelCheck';
  const heroTarget =
    hero?.criterion?.status === 'ok'
      ? hero.criterion.targetKm !== undefined
        ? t(isLevelHero ? 'maintenance.nextAtKm' : nextKmLabelKey, {
            value: formatDistance(hero.criterion.targetKm, vehicle.preferredDistanceUnit, language),
          })
        : hero.criterion.targetDate !== undefined
          ? t('maintenance.remainingDays', {
              count: Math.max(0, calendarDayDiff(today, hero.criterion.targetDate)),
            })
          : null
      : null;
  const intervalLine =
    hero?.interval !== null && hero?.interval !== undefined
      ? hero.unit === 'km'
        ? t(isLevelHero ? 'maintenance.levelCheckEvery' : 'maintenance.intervalEvery', {
            value: formatDistance(hero.interval, vehicle.preferredDistanceUnit, language),
          })
        : t(isLevelHero ? 'maintenance.levelCheckEveryDays' : 'maintenance.intervalEveryDays', {
            count: hero.interval,
          })
      : null;

  const isFeatured = variant === 'featured';

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        {isFeatured ? (
          <AppIcon name="calendar" size={36} color={MotorColors.petroleum} />
        ) : (
          <AppIcon name="oil" size={20} />
        )}
        <ThemedText
          type="smallBold"
          style={[styles.cardHeading, isFeatured && styles.featuredHeading]}
        >
          {isFeatured ? t('maintenance.nextMaintenance') : t('maintenance.oilScheduleTitle')}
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
            style={({ pressed }) => [styles.primaryButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.primaryButtonText}>
              {t('common.retry')}
            </ThemedText>
          </Pressable>
        </View>
      ) : isFeatured && !hero ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('maintenance.scheduleNotConfigured')}
        </ThemedText>
      ) : !isFeatured && rows.length === 0 ? (
        <ThemedText type="small" themeColor="textSecondary">
          {t('maintenance.scheduleNotConfigured')}
        </ThemedText>
      ) : (
        <View style={styles.scheduleList}>
          {isFeatured && hero?.criterion ? (
            <>
              <View style={styles.heroRow}>
                <View style={styles.heroIconWrap}>
                  <AppIcon name="oil" size={83} color={MotorColors.warning} />
                </View>
                <View style={styles.heroTextCol}>
                  <ThemedText type="smallBold" style={styles.heroLabel} numberOfLines={2}>
                    {t(hero.labelKey)}
                  </ThemedText>
                  {hero.criterion.status === 'ok' && heroTarget ? (
                    <View style={[styles.statusChip, styles.statusWarningBg, styles.heroChip]}>
                      <ThemedText type="smallBold" style={styles.statusWarningText}>
                        {heroTarget}
                      </ThemedText>
                    </View>
                  ) : null}
                  {hero.criterion.status === 'due' ? (
                    <View style={[styles.statusChip, styles.statusDueBg, styles.heroChip]}>
                      <ThemedText type="smallBold" style={styles.statusDueText}>
                        {t('maintenance.statusDue')}
                      </ThemedText>
                    </View>
                  ) : null}
                  {intervalLine ? (
                    <ThemedText type="small" style={styles.intervalLine}>
                      {intervalLine}
                    </ThemedText>
                  ) : null}
                </View>
              </View>
            </>
          ) : null}
          {(isFeatured ? [] : rows).map(({ key, label, criterion }) => (
            <View key={key} style={styles.scheduleRow}>
              <ThemedText type="small" themeColor="textSecondary" style={styles.scheduleLabel}>
                {label}
              </ThemedText>
              <View style={styles.scheduleValueWrap}>
                <ThemedText type="smallBold">{criterionValue(criterion)}</ThemedText>
                {criterion.status === 'ok' ? (
                  <View style={[styles.statusChip, styles.statusOkBg]}>
                    <ThemedText type="smallBold" style={styles.statusOkText}>
                      {t('maintenance.statusOk')}
                    </ThemedText>
                  </View>
                ) : null}
                {criterion.status === 'due' ? (
                  <View style={[styles.statusChip, styles.statusDueBg]}>
                    <ThemedText type="smallBold" style={styles.statusDueText}>
                      {t('maintenance.statusDue')}
                    </ThemedText>
                  </View>
                ) : null}
              </View>
            </View>
          ))}
          {(isFeatured ? featured : rows).some((row) => row.criterion?.status === 'unknown') ? (
            <ThemedText type="small" themeColor="textSecondary">
              {t('maintenance.scheduleNoBaseline')}
            </ThemedText>
          ) : null}
        </View>
      )}
      {footer}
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
  },
  featuredHeading: {
    fontSize: 20,
  },
  loading: {
    gap: Spacing.two,
  },
  scheduleList: {
    gap: Spacing.two,
  },
  heroRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    marginLeft: Spacing.three,
  },
  heroIconWrap: {
    width: 74,
    height: 74,
    borderRadius: Radii.medium,
    backgroundColor: `${MotorColors.warning}26`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroTextCol: {
    flex: 1,
    gap: Spacing.half,
    justifyContent: 'center',
  },
  heroLabel: {
    color: MotorColors.text,
    fontSize: 18,
  },
  heroChip: {
    alignSelf: 'flex-start',
  },
  intervalLine: {
    fontSize: 15,
    // Mismo gris que textSecondary al 70% — subtítulo que acompaña sin competir.
    color: `${MotorColors.textSecondary}B3`,
  },
  scheduleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: Spacing.two,
  },
  scheduleLabel: {
    flexShrink: 1,
  },
  scheduleValueWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  statusChip: {
    borderRadius: Radii.medium,
    paddingHorizontal: Spacing.two,
    paddingVertical: Spacing.half,
  },
  statusOkBg: {
    backgroundColor: `${MotorColors.action}1F`,
  },
  statusOkText: {
    color: MotorColors.action,
    fontSize: 12,
  },
  statusDueBg: {
    backgroundColor: MotorColors.errorSurface,
  },
  statusDueText: {
    color: MotorColors.error,
    fontSize: 12,
  },
  statusWarningBg: {
    backgroundColor: `${MotorColors.warning}26`,
  },
  statusWarningText: {
    color: MotorColors.warning,
    fontSize: 16,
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
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
