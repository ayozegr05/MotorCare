import {
  MAINTENANCE_CATEGORIES,
  type MaintenanceCategory,
  type MaintenanceRecord,
} from '@/features/maintenance/types';

/**
 * Visual bucket a record presents as. `workshop` is NOT a stored category:
 * it is a view over `serviceLocation` — any record done at a workshop (a
 * part swapped by a shop, a brakes job, an oil change…) presents as a
 * Taller job for title/icon purposes. Stored `inspection` rows keep their
 * own bucket — the category is never reinterpreted.
 */
export type RecordBucket = MaintenanceCategory | 'workshop';

export function recordBucket(record: MaintenanceRecord): RecordBucket {
  return record.serviceLocation === 'workshop' ? 'workshop' : record.category;
}

/**
 * Selectable filter buckets — exactly the five approved tabs. Taller
 * (workshop) cuts across categories; legacy `inspection` records get no
 * tab: they stay reachable via "Todas", their detail and the edit flow,
 * but never as a main tab.
 */
export const MAINTENANCE_FILTERS = [
  ...MAINTENANCE_CATEGORIES.filter((c) => c !== 'inspection'),
  'workshop',
] as const;

/** `null` = "Todas" — no category filter applied. */
export type CategoryFilter = RecordBucket | null;

/**
 * In-memory bucket filter for the maintenance history. `null` keeps the
 * full history. Buckets are orthogonal views over the same rows — they are
 * NOT a partition: `parts` keeps every parts record regardless of where
 * the work was done, and `workshop` keeps every record done at a workshop
 * regardless of its category. A part swapped at a shop therefore appears
 * under Piezas AND under Taller — same row, two views, no duplication.
 * Order preserved.
 */
export function filterRecordsByCategory(
  records: MaintenanceRecord[],
  filter: CategoryFilter,
): MaintenanceRecord[] {
  if (filter === null) return records;
  if (filter === 'workshop') {
    return records.filter((record) => record.serviceLocation === 'workshop');
  }
  return records.filter((record) => record.category === filter);
}
