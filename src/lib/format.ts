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
