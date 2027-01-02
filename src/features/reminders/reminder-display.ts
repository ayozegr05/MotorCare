/**
 * Display helpers for real reminder entries — titles, cadence phrases and
 * row meta lines. Pure functions over `ReminderEntry`; no storage, no mocks.
 */

import type { TFunction } from 'i18next';

import type { AppIconName } from '@/components/app-icon';
import type { ReminderEntry, ReminderKind } from '@/features/reminders/types';
import type { DistanceUnit } from '@/features/vehicles/types';
import { formatDistance } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
import { formatCalendarDate } from '@/lib/format';

export const REMINDER_KIND_ICONS: Record<ReminderKind, AppIconName> = {
  oil: 'oil',
  levelCheck: 'oilDrop',
  manual: 'partGeneric',
};

export function reminderTitle(entry: ReminderEntry, t: TFunction): string {
  return entry.customTitle ?? t(`reminders.type_${entry.kind}`);
}

/**
 * Cadence phrase — manual: "Cada 5 años"; synced kinds compose their
 * configured intervals: "Cada 6 meses · 15.000 km". Days translate to
 * months only when they divide evenly (30 days/month, the canonical rule).
 */
export function reminderCadenceText(
  entry: ReminderEntry,
  t: TFunction,
  distanceUnit: DistanceUnit,
  language: AppLanguage,
): string {
  if (entry.kind === 'manual') {
    const key =
      entry.cadenceUnit === 'weeks'
        ? 'everyWeeks'
        : entry.cadenceUnit === 'months'
          ? 'everyMonths'
          : 'everyYears';
    return t(`reminders.${key}`, { count: entry.cadenceValue ?? 0 });
  }
  const parts: string[] = [];
  if (entry.intervalDays != null) {
    parts.push(
      entry.intervalDays % 30 === 0
        ? t('reminders.everyMonths', { count: entry.intervalDays / 30 })
        : t('reminders.everyDays', { count: entry.intervalDays }),
    );
  }
  if (entry.intervalKm != null) {
    parts.push(formatDistance(entry.intervalKm, distanceUnit, language));
  }
  return parts.join(' · ');
}

/**
 * Humanized elapsed overdue text — "hace 10 meses y 8 días" instead of raw
 * day counts. Two consecutive units at most, composed from per-unit plural
 * fragments (i18next pluralizes one variable per key, hence the pieces).
 */
export function overdueElapsedText(
  elapsed: { years: number; months: number; days: number },
  t: TFunction,
): string {
  const parts: string[] = [];
  if (elapsed.years > 0) {
    parts.push(t('reminders.elapsedYears', { count: elapsed.years }));
    if (elapsed.months > 0) {
      parts.push(t('reminders.elapsedMonths', { count: elapsed.months }));
    }
  } else if (elapsed.months > 0) {
    parts.push(t('reminders.elapsedMonths', { count: elapsed.months }));
    if (elapsed.days > 0) {
      parts.push(t('reminders.elapsedDays', { count: elapsed.days }));
    }
  } else {
    parts.push(t('reminders.elapsedDays', { count: elapsed.days }));
  }
  return parts.join(` ${t('reminders.elapsedAnd')} `);
}

/**
 * Row meta line — overdue: "Vencido · hace 12 días"
 * (plain "Vencido" when only a km target passed and no day count exists);
 * upcoming: cadence plus the due date, the target km, or nothing when no
 * baseline exists yet.
 */
export function reminderMeta(
  entry: ReminderEntry,
  t: TFunction,
  language: AppLanguage,
  distanceUnit: DistanceUnit,
): string {
  if (entry.postponedUntil) {
    return t('reminders.postponedMeta', {
      date: formatCalendarDate(entry.postponedUntil, language),
    });
  }
  if (entry.status === 'overdue') {
    if (entry.overdueElapsed != null) {
      return t('reminders.overdueElapsedMeta', {
        elapsed: overdueElapsedText(entry.overdueElapsed, t),
      });
    }
    if (entry.overdueKm != null) {
      return t('reminders.overdueMetaKm', {
        distance: formatDistance(entry.overdueKm, distanceUnit, language),
      });
    }
    return t('reminders.overdueMetaNoDays');
  }
  const cadence = reminderCadenceText(entry, t, distanceUnit, language);
  if (entry.nextDue) {
    return entry.dueToday
      ? `${cadence} · ${t('reminders.dueToday')}`
      : `${cadence} · ${formatCalendarDate(entry.nextDue, language)}`;
  }
  if (entry.nextDueKm != null) {
    return `${cadence} · ${formatDistance(entry.nextDueKm, distanceUnit, language)}`;
  }
  return cadence;
}
