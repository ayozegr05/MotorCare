import type { TFunction } from 'i18next';

import type { AppIconName } from '@/components/app-icon';

/**
 * Reusable part suggestions offered as quick-pick chips in the parts form.
 * Keys are canonical (stored verbatim in `component` when picked); the
 * labels are i18n (`maintenance.partComponents.*` for chips/display,
 * `maintenance.partComponentNames.*` lowercase for inline title use).
 * Free-text components not in this list are stored and shown verbatim.
 */
export const PART_COMPONENT_KEYS = [
  'battery',
  'sparkPlugs',
  'coil',
  'cables',
  'distributor',
] as const;
export type PartComponentKey = (typeof PART_COMPONENT_KEYS)[number];

/** Approved icon per catalog component; anything else uses the generic
 *  gear+belt art (the "otra pieza" look from the mockup). */
const COMPONENT_ICONS: Record<PartComponentKey, AppIconName> = {
  battery: 'partBattery',
  sparkPlugs: 'partSparkPlug',
  coil: 'partCoil',
  cables: 'partCables',
  distributor: 'partDistributor',
};

export function isPartComponentKey(
  component: string | null | undefined,
): component is PartComponentKey {
  return !!component && (PART_COMPONENT_KEYS as readonly string[]).includes(component);
}

/** Icon for a stored component — catalog keys map to their own art,
 *  custom parts get the generic gear+belt icon. */
export function partComponentIcon(component: string | null | undefined): AppIconName {
  return isPartComponentKey(component) ? COMPONENT_ICONS[component] : 'partGeneric';
}

/** Display label: catalog keys translate, free text passes verbatim. */
export function partComponentLabel(component: string | null | undefined, t: TFunction): string {
  if (!component) return '';
  return isPartComponentKey(component) ? t(`maintenance.partComponents.${component}`) : component;
}

/** Lowercase inline label for derived titles ("Cambio de batería").
 *  Custom free text drops its first letter to lowercase — the label
 *  always sits mid-title ("cambio de bobina, bujías y defensa"); when a
 *  title starts with it, the caller capitalises the composed string. */
export function partComponentInlineLabel(
  component: string | null | undefined,
  t: TFunction,
): string {
  if (!component) return '';
  return isPartComponentKey(component)
    ? t(`maintenance.partComponentNames.${component}`)
    : component.charAt(0).toLowerCase() + component.slice(1);
}

/** Single badge icon for a components list — the component's own art when
 *  exactly one, the generic gear+belt when several (a lone "battery" icon
 *  would misrepresent "bujías y cables"). */
export function partComponentsIcon(components: string[] | null | undefined): AppIconName {
  return components?.length === 1 ? partComponentIcon(components[0]) : 'partGeneric';
}

/** Icons for the detail hero cluster — up to `max` component arts; extras
 *  collapse into the generic icon as a "+more" tail. */
export function partComponentsIcons(
  components: string[] | null | undefined,
  max = 4,
): AppIconName[] {
  if (!components || components.length === 0) return ['partGeneric'];
  if (components.length <= max) return components.map((c) => partComponentIcon(c));
  return [...components.slice(0, max - 1).map((c) => partComponentIcon(c)), 'partGeneric'];
}

/** Display label for a components list — "Batería", "Bujías y cables",
 *  "Batería, bujías y bobina". Catalog keys translate; free text passes
 *  verbatim in first position and drops to lowercase mid-list
 *  ("Batería y defensa"). */
export function partComponentsLabel(components: string[] | null | undefined, t: TFunction): string {
  if (!components || components.length === 0) return '';
  const labels = components.map((c, i) => {
    const label = partComponentLabel(c, t);
    return i > 0 && !isPartComponentKey(c) ? label.charAt(0).toLowerCase() + label.slice(1) : label;
  });
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(', ')} ${listConjunction(t, labels.at(-1)!)} ${labels.at(-1)}`;
}

/** Lowercase inline label for derived titles over several components —
 *  "batería", "bujías y cables" ("Cambio de bujías y cables"). */
export function partComponentsInlineLabel(
  components: string[] | null | undefined,
  t: TFunction,
): string {
  if (!components || components.length === 0) return '';
  const labels = components.map((c) => partComponentInlineLabel(c, t));
  if (labels.length === 1) return labels[0];
  return `${labels.slice(0, -1).join(', ')} ${listConjunction(t, labels.at(-1)!)} ${labels.at(-1)}`;
}

/** Copulative conjunction before `next` — Spanish turns "y" into "e"
 *  before an /i-/ sound ("cambio e inspección"); "hia-"/"hie-" keep
 *  "y" (rising diphthong, /ja/, /je/). Other conjunctions pass through. */
export function listConjunction(t: TFunction, next: string): string {
  const and = t('common.and');
  return and === 'y' && (/^i/i.test(next) || (/^hi/i.test(next) && !/^hi[ae]/i.test(next)))
    ? 'e'
    : and;
}
