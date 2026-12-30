/**
 * Canonical distance handling.
 *
 * The odometer is always stored in kilometres. Miles are converted only at the
 * input/output boundary using the exact international factor (1 mi =
 * 1.609344 km), so a mi→km→mi round-trip preserves the entered value within
 * floating-point tolerance (~1e-9 relative).
 */

import { formatNumber } from '@/lib/format';
import type { AppLanguage } from '@/i18n';
import type { DistanceUnit } from '@/features/vehicles/types';

export const KM_PER_MILE = 1.609344;

/** Max decimals shown when converting the odometer text between units. */
const ODOMETER_DISPLAY_MAX_DECIMALS = 4;

/**
 * Parses a number the user typed, tolerating a decimal comma. Returns NaN for
 * empty input — `Number('')` would silently coerce to 0.
 */
export function parseUserNumber(raw: string): number {
  const normalized = raw.trim().replace(/\s/g, '').replace(',', '.');
  return normalized === '' ? NaN : Number(normalized);
}

/**
 * Renders an odometer-style input grouped with the locale thousands
 * separator (es `195.000`, en `195,000`). Display-only — apply it while the
 * field is NOT focused and keep digits-only text in state, so
 * {@link parseUserNumber} and every downstream parser keep working.
 */
export function groupOdometerInput(raw: string, language: AppLanguage): string {
  const digits = raw.replace(/\D/g, '');
  return digits === '' ? '' : formatNumber(Number(digits), language);
}

/** Converts a user-entered distance into canonical kilometres. */
export function distanceToKm(value: number, unit: DistanceUnit): number {
  return unit === 'mi' ? value * KM_PER_MILE : value;
}

/**
 * Canonical kilometre storage precision: metre-level (3 decimals), the same
 * rounding the vehicle edit form applies when pre-filling the odometer.
 */
const CANONICAL_KM_FACTOR = 1000;

/**
 * Converts a user-entered distance into canonical kilometres quantized to
 * metre precision. Display-rounded values (e.g. a mi figure shown with 4
 * decimals) round-trip back to the exact canonical km, so unit switches never
 * accumulate floating-point residue like 5000.000062464001.
 */
export function toCanonicalKm(value: number, unit: DistanceUnit): number {
  return Math.round(distanceToKm(value, unit) * CANONICAL_KM_FACTOR) / CANONICAL_KM_FACTOR;
}

/** Converts canonical kilometres into the vehicle's display unit. */
export function kmToDistance(km: number, unit: DistanceUnit): number {
  return unit === 'mi' ? km / KM_PER_MILE : km;
}

/**
 * Converts an odometer text between display units while preserving the same
 * physical distance.
 *
 * Rules:
 * - Same unit, empty or unparsable text → returned unchanged (empty stays
 *   empty; invalid text is preserved so validation can flag it).
 * - Otherwise the value is converted through canonical kilometres and shown
 *   with at most {@link ODOMETER_DISPLAY_MAX_DECIMALS} decimals, which keeps
 *   the round-trip error at sub-metre level.
 */
export function convertOdometerText(
  rawText: string,
  fromUnit: DistanceUnit,
  toUnit: DistanceUnit,
): string {
  if (fromUnit === toUnit) {
    return rawText;
  }
  const parsed = parseUserNumber(rawText);
  if (rawText.trim() === '' || !Number.isFinite(parsed) || parsed < 0) {
    return rawText;
  }
  const factor = 10 ** ODOMETER_DISPLAY_MAX_DECIMALS;
  const converted = kmToDistance(distanceToKm(parsed, fromUnit), toUnit);
  return String(Math.round(converted * factor) / factor);
}

/**
 * Formats a canonical kilometre value for display in the given unit, e.g.
 * "275,370 km" or "171,107 mi". `unitLabel` allows a localized unit string;
 * it defaults to the unit code.
 */
export function formatDistance(
  km: number,
  unit: DistanceUnit,
  language: AppLanguage,
  unitLabel: string = unit,
): string {
  return `${formatNumber(kmToDistance(km, unit), language)} ${unitLabel}`;
}
