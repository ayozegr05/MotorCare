import type { TFunction } from 'i18next';

import { listConjunction, partComponentsInlineLabel } from '@/features/maintenance/part-components';
import {
  brakeRecordTitleKey,
  tireRecordTitleKey,
  type BrakeWork,
  type MaintenanceRecord,
  type PartDetails,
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

/** Natural list join: "A", "A y B", "A, B y C" (the conjunction is i18n
 *  and follows the Spanish y→e rule via `listConjunction`). Work names
 *  are stored lowercase, so the first one is capitalised. */
function joinLabels(labels: string[], t: TFunction): string {
  const [first, ...rest] = labels;
  const list = first ? [first.charAt(0).toUpperCase() + first.slice(1), ...rest] : [];
  if (list.length <= 1) return list[0] ?? '';
  return `${list.slice(0, -1).join(', ')} ${listConjunction(t, list.at(-1)!)} ${list.at(-1)}`;
}

export function brakeRecordTitle(work: BrakeWork[] | null | undefined, t: TFunction): string {
  if (work && work.length >= 2) {
    return t('maintenance.brakeRecordListTitle', {
      works: joinLabels(
        work.map((w) => t(`maintenance.brakeWorkNames.${w}`)),
        t,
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
        t,
      ),
    });
  }
  return t(tireRecordTitleKey(work));
}

/**
 * Parts record title — "Cambio de batería", "Cambio y reparación de
 * bujías y cables". Work + component list compose through per-work keys
 * with a `{{component}}` placeholder so each language orders the pair
 * its own way; several works join in natural list form through the
 * `*RecordListTitle` keys (same as brakes'/tires' multi-work titles);
 * a missing half falls back to the component names alone or a generic
 * per-work title; nothing stored at all gives the generic "Registro de
 * pieza". The first letter is capitalised here because work names are
 * stored lowercase.
 */
export function partRecordTitle(parts: PartDetails | null | undefined, t: TFunction): string {
  const component = partComponentsInlineLabel(parts?.components, t);
  const works = parts?.works ?? [];
  const worksLabel = () =>
    joinLabels(
      works.map((w) => t(`maintenance.partWorkNames.${w}`)),
      t,
    );
  const title =
    works.length >= 2
      ? component
        ? t('maintenance.partRecordListTitle', { works: worksLabel(), component })
        : t('maintenance.partRecordListTitleNoComponent', { works: worksLabel() })
      : works.length === 1 && component
        ? t(`maintenance.partTitles.${works[0]}`, { component })
        : component
          ? component
          : works.length === 1
            ? t(`maintenance.partTitlesNoComponent.${works[0]}`)
            : t('maintenance.partRecordGeneric');
  return title.charAt(0).toUpperCase() + title.slice(1);
}

/**
 * Row title for the Taller history — the same derived titles the category
 * screens use ("Cambio de aceite", "Cambio de discos"…). A record with no
 * specialized details at all — e.g. one logged from the Taller quick form,
 * which stores its "Descripción del trabajo" in `notes` — shows that
 * description (first line) instead of the generic category name, and only
 * falls back to the generic when there is no description either.
 */
export function workshopRecordTitle(record: MaintenanceRecord, t: TFunction): string {
  if (!record.oil && !record.brakes && !record.tires && !record.parts) {
    const description = record.notes?.split('\n', 1)[0].trim();
    if (description) {
      return description;
    }
  }
  switch (record.category) {
    case 'oil':
      return t('maintenance.sectionOil');
    case 'brakes':
      return brakeRecordTitle(record.brakes?.work, t);
    case 'tires':
      return tireRecordTitle(record.tires?.work, t);
    case 'parts':
      return partRecordTitle(record.parts, t);
    default:
      return t(`maintenance.categories.${record.category}`);
  }
}
