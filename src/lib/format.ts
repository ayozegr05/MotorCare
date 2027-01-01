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

/**
 * Compact variant of {@link formatCalendarDate}: numeric day/month with a
 * four-digit year (es: `22/12/2026`, en: `12/22/2026`). Used in dense rows
 * where the medium "22 dic 2026" form wraps.
 */
export function formatCalendarDateShort(isoDate: string, language: AppLanguage): string {
  const [year, month, day] = isoDate.split('-').map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return new Intl.DateTimeFormat(language, {
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(utcDate);
}

/**
 * Month name for a 1-12 calendar month, capitalised for display
 * ("Diciembre", "December"). UTC-built so no timezone shifts it.
 */
export function formatMonthName(month: number, language: AppLanguage): string {
  const name = new Intl.DateTimeFormat(language, { month: 'long', timeZone: 'UTC' }).format(
    new Date(Date.UTC(2020, month - 1, 1)),
  );
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/**
 * Returns the calendar date (`YYYY-MM-DD`) of `now` in the device's local
 * timezone.
 *
 * `new Date().toISOString().slice(0, 10)` yields the UTC day, which differs
 * from the local day near midnight and would advance or delay maintenance
 * state. The day boundary follows the user's clock, so year/month/day are
 * read from the local components and zero-padded.
 */
export function localCalendarDate(now: Date = new Date()): string {
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${now.getFullYear()}-${month}-${day}`;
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

const DECIMAL_SEPARATOR: Record<AppLanguage, string> = { es: ',', en: '.' };

/**
 * Renders a decimal-capable input grouped with the locale thousands
 * separator while preserving the decimal part as typed (es `1.234,56`,
 * en `1,234.56`). Display-only — apply it while the field is NOT focused and
 * keep the raw text in state, so `parseUserNumber` keeps working.
 */
export function groupAmountInput(raw: string, language: AppLanguage): string {
  if (raw.trim() === '') return raw;
  const sepIdx = raw.search(/[.,]/);
  const intDigits = (sepIdx === -1 ? raw : raw.slice(0, sepIdx)).replace(/\D/g, '');
  if (intDigits === '') return raw;
  const grouped = formatNumber(Number(intDigits), language);
  if (sepIdx === -1) return grouped;
  return `${grouped}${DECIMAL_SEPARATOR[language]}${raw.slice(sepIdx + 1).replace(/\D/g, '')}`;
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
