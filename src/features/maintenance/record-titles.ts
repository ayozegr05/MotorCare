import type { TFunction } from 'i18next';

import {
  brakeRecordTitleKey,
  tireRecordTitleKey,
  type BrakeWork,
  type TireWork,
} from '@/features/maintenance/types';

/**
 * Derived record titles for the category history rows and the detail
 * header. Single-work records keep their per-work title ("Cambio de
 * pastillas", "Rotación de neumáticos"); multi-work records join the work
 * names in natural list form + the category suffix ("Pastillas y discos
 * de frenos", "Cambio, reparación y rotación de neumáticos"); empty falls
 * back to the generic "Mantenimiento de…".
 */

/** Natural list join: "A", "A y B", "A, B y C" (the conjunction is i18n).
 *  Work names are stored lowercase, so the first one is capitalised. */
function joinLabels(labels: string[], and: string): string {
  const [first, ...rest] = labels;
  const list = first ? [first.charAt(0).toUpperCase() + first.slice(1), ...rest] : [];
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} ${and} ${list.at(-1)}`;
}

export function brakeRecordTitle(work: BrakeWork[] | null | undefined, t: TFunction): string {
  if (work && work.length >= 2) {
    return t('maintenance.brakeRecordListTitle', {
      works: joinLabels(
        work.map((w) => t(`maintenance.brakeWorkNames.${w}`)),
        t('common.and'),
      ),
    });
  }
  return t(brakeRecordTitleKey(work));
}

export function tireRecordTitle(work: TireWork[] | null | undefined, t: TFunction): string {
  if (work && work.length >= 2) {
    return t('maintenance.tireRecordListTitle', {
      works: joinLabels(
        work.map((w) => t(`maintenance.tireWorkNames.${w}`)),
        t('common.and'),
      ),
    });
  }
  return t(tireRecordTitleKey(work));
}
