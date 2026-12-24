/**
 * Locale-aware formatting helpers.
 *
 * All values are stored canonically (ISO-8601 dates, kilometres, litres, EUR
 * minor-safe decimals) and only formatted at display time through these
 * helpers, keyed by the active app language.
 */

import type { AppLanguage } from '@/i18n';

export function formatDate(date: Date, language: AppLanguage): string {
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium' }).format(date);
}

/**
 * Formats an ISO-8601 calendar date (`YYYY-MM-DD`) for display.
 *
 * Calendar dates carry no instant: rendering them in the local timezone
 * would shift the day for devices behind UTC (e.g. America/Los_Angeles
 * shows 2026-01-15 as Jan 14). The components are interpreted and rendered
 * in UTC so the stored day is always the displayed day.
 */
export function formatCalendarDate(isoDate: string, language: AppLanguage): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(language, { dateStyle: 'medium', timeZone: 'UTC' }).format(
    utcDate,
  );
}

export function formatNumber(
  value: number,
  language: AppLanguage,
  maximumFractionDigits = 0,
): string {
  return new Intl.NumberFormat(language, { maximumFractionDigits }).format(value);
}

export function formatDistanceKm(km: number, language: AppLanguage): string {
  return `${formatNumber(km, language)} km`;
}

export function formatLiters(liters: number, language: AppLanguage): string {
  return `${formatNumber(liters, language, 2)} L`;
}

/**
 * Formats a monetary amount. Falls back to "amount CODE" when the runtime's
 * Intl implementation lacks currency support.
 */
export function formatCurrency(amount: number, currency: string, language: AppLanguage): string {
  try {
    return new Intl.NumberFormat(language, { style: 'currency', currency }).format(amount);
  } catch {
    return `${formatNumber(amount, language, 2)} ${currency}`;
  }
}
