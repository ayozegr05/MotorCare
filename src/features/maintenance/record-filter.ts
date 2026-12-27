import {
  MAINTENANCE_CATEGORIES,
  type MaintenanceCategory,
  type MaintenanceRecord,
} from '@/features/maintenance/types';

/**
 * Visual bucket a record belongs to. `workshop` is NOT a stored category: a
 * `parts` record done at a workshop (`atWorkshop === true`) presents as a
 * workshop job, while `parts` with `atWorkshop` false/null stays in Parts.
 * Stored `inspection` rows keep their own bucket — the category is never
 * reinterpreted as workshop work.
 */
export type RecordBucket = MaintenanceCategory | 'workshop';

export function recordBucket(record: MaintenanceRecord): RecordBucket {
  return record.category === 'parts' && record.atWorkshop === true ? 'workshop' : record.category;
}

/**
 * Selectable filter buckets — exactly the five approved tabs. Taller
 * (workshop) splits workshop-done parts out of Parts. Legacy `inspection`
 * records get no tab: they stay reachable via "Todas", their detail and the
 * edit flow, but never as a main tab.
 */
export const MAINTENANCE_FILTERS = [
  ...MAINTENANCE_CATEGORIES.filter((c) => c !== 'inspection'),
  'workshop',
] as const;

/** `null` = "Todas" — no category filter applied. */
export type CategoryFilter = RecordBucket | null;

/**
 * In-memory bucket filter for the maintenance history. `null` keeps the full
 * history; a bucket keeps only its own records. Order preserved.
 */
export function filterRecordsByCategory(
  records: MaintenanceRecord[],
  filter: CategoryFilter,
): MaintenanceRecord[] {
  if (filter === null) return records;
  return records.filter((record) => recordBucket(record) === filter);
}
