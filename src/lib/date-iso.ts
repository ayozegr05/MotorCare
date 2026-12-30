/** `YYYY-MM-DD` shape only — strict calendar validity stays in validation. */
const ISO_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

export function isIsoDateShape(value: string): boolean {
  return ISO_DATE_PATTERN.test(value.trim());
}

/**
 * Local calendar components of a stored `YYYY-MM-DD` value, with no timezone
 * reinterpretation — the day the user sees is the day that is stored.
 */
export function isoToLocalDate(isoDate: string): Date | null {
  const [year, month, day] = isoDate.split('-').map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
}

/** Picked calendar day back to `YYYY-MM-DD` using local components. */
export function localDateToIso(date: Date): string {
  const month = `${date.getMonth() + 1}`.padStart(2, '0');
  const day = `${date.getDate()}`.padStart(2, '0');
  return `${date.getFullYear()}-${month}-${day}`;
}
