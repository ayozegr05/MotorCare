/**
 * Maintenance form validation.
 *
 * `validateMaintenanceInput` takes raw form values (strings, exactly as the
 * user typed them) and returns canonical `NewMaintenanceRecord` data. Field
 * errors are symbolic keys the UI maps to translated messages.
 *
 * Canonical storage rules: `performedAt` is stored as an ISO-8601 date
 * (`YYYY-MM-DD`, no time component — a maintenance happens on a day, not an
 * instant), `odometerKm` in kilometres converted from the vehicle's
 * preferred input unit, `cost` as a non-negative number.
 */

import {
  BRAKE_AXLES,
  BRAKE_WORKS,
  MAINTENANCE_CATEGORIES,
  PART_WORKS,
  TIRE_POSITIONS,
  TIRE_WORKS,
  type BrakeAxle,
  type BrakeWork,
  type MaintenanceRecord,
  type NewMaintenanceRecord,
  type PartWork,
  type ServiceLocation,
  type TirePosition,
  type TireWork,
} from '@/features/maintenance/types';
import { isPartComponentKey } from '@/features/maintenance/part-components';
import type { DistanceUnit } from '@/features/vehicles/types';
import { convertOdometerText, parseUserNumber, toCanonicalKm } from '@/features/vehicles/units';

export interface MaintenanceFormValues {
  category: string;
  /** Date as typed by the user, expected `YYYY-MM-DD`. */
  performedAt: string;
  /** Odometer as typed, expressed in the vehicle's preferred distance unit. */
  odometer: string;
  cost: string;
  provider: string;
  /**
   * Workshop choice — only meaningful for `parts`. Three states: `true` = done
   * at a workshop, `false` = DIY, `null` = not specified (default; a legacy
   * NULL stays NULL until the user explicitly picks an option).
   */
  atWorkshop: boolean | null;
  /**
   * Canonical service location, carried verbatim through the form — the UI
   * does not expose it yet, so prefilling keeps an existing value intact
   * on save instead of silently resetting it to 'unknown'.
   */
  serviceLocation: ServiceLocation;
  notes: string;
  /** Oil-change fields — only validated when category is `oil`. */
  oilType: string;
  /**
   * Legacy oil filter reference. The form no longer renders an input for it;
   * when editing a legacy record it is carried verbatim so saving never
   * loses the stored text. Concrete filters are tracked as `parts` records.
   */
  oilFilter: string;
  /**
   * "Oil filter included" checkbox — the only filter input the form offers.
   * Checked = included in this change, unchecked = not included.
   */
  oilFilterIncluded: boolean;
  oilLiters: string;
  /**
   * Brake-job fields — only validated when category is `brakes`. `brakeWork`
   * holds the selected {@link BrakeWork} keys (multi-select); `brakeAxle` is
   * the single-select axle, null = "No indicado".
   */
  brakeWork: BrakeWork[];
  brakeAxle: BrakeAxle | null;
  /**
   * Tire-job fields — only validated when category is `tires`. `tireWork`
   * holds the selected {@link TireWork} keys (multi-select); `tirePositions`
   * the wheels the job applied to (empty = not recorded). `tireBrand` and
   * `tireSize` are free text in "Detalles (opcional)".
   */
  tireWork: TireWork[];
  tirePositions: TirePosition[];
  tireBrand: string;
  tireSize: string;
  /**
   * Part-job fields — only validated when category is `parts`.
   * `partComponents` holds the selected catalog keys plus any custom
   * free-text parts (at least one entry required); `partCustom` is the
   * "Otra pieza" input draft, merged into `partComponents` on submit.
   * `partWork` is the single main work shared by all components
   * (required). `serviceLocation` is the visible "Dónde se hizo" chips.
   */
  partComponents: string[];
  partCustom: string;
  partWork: PartWork | null;
}

export type MaintenanceField = keyof MaintenanceFormValues;

export type MaintenanceFieldError =
  | 'required'
  | 'invalidCategory'
  | 'invalidDate'
  | 'invalidOdometer'
  | 'invalidCost'
  | 'invalidLiters';

export type MaintenanceValidation =
  | { success: true; data: NewMaintenanceRecord }
  | { success: false; errors: Partial<Record<MaintenanceField, MaintenanceFieldError>> };

const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

/**
 * Strict calendar check for `YYYY-MM-DD`: the components must survive a
 * UTC round-trip so rollovers like 2026-02-30 are rejected.
 */
export function isValidISODate(text: string): boolean {
  const match = ISO_DATE.exec(text.trim());
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return (
    date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
  );
}

function isMember<T extends readonly string[]>(value: string, allowed: T): value is T[number] {
  return (allowed as readonly string[]).includes(value);
}

function normalizeOptional(value: string): string | null {
  const trimmed = value.trim();
  return trimmed ? trimmed : null;
}

export function validateMaintenanceInput(
  values: MaintenanceFormValues,
  vehicleId: number,
  distanceUnit: DistanceUnit,
): MaintenanceValidation {
  const errors: Partial<Record<MaintenanceField, MaintenanceFieldError>> = {};

  // `other` is not offered for new records but stays selectable when editing a
  // legacy row, so saving it never forces a silent recategorization.
  if (!isMember(values.category, [...MAINTENANCE_CATEGORIES, 'other'])) {
    errors.category = 'invalidCategory';
  }

  const performedAt = values.performedAt.trim();
  if (!performedAt) {
    errors.performedAt = 'required';
  } else if (!isValidISODate(performedAt)) {
    errors.performedAt = 'invalidDate';
  }

  const odometerText = values.odometer.trim();
  let odometerKm: number | null = null;
  if (odometerText) {
    const parsed = parseUserNumber(odometerText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.odometer = 'invalidOdometer';
    } else {
      odometerKm = toCanonicalKm(parsed, distanceUnit);
    }
  }

  const costText = values.cost.trim();
  let cost: number | null = null;
  if (costText) {
    const parsed = parseUserNumber(costText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.cost = 'invalidCost';
    } else {
      cost = parsed;
    }
  }

  // Brake specifics are validated only for brakes records; for other
  // categories the fields are hidden and the output carries `brakes: null`.
  const isBrakes = values.category === 'brakes';
  const brakes = isBrakes
    ? {
        // Keep only known keys, re-ordered canonically — the UI toggles in
        // tap order but storage and summaries follow BRAKE_WORKS order.
        work: BRAKE_WORKS.filter((work) => values.brakeWork.includes(work)),
        axle:
          values.brakeAxle !== null && isMember(values.brakeAxle, BRAKE_AXLES)
            ? values.brakeAxle
            : null,
      }
    : null;

  // Tire specifics follow the same contract as brakes: validated only for
  // tires records; the output carries `tires: null` for every other category.
  const isTires = values.category === 'tires';
  const tires = isTires
    ? {
        work: TIRE_WORKS.filter((work) => values.tireWork.includes(work)),
        positions: TIRE_POSITIONS.filter((position) => values.tirePositions.includes(position)),
        brand: normalizeOptional(values.tireBrand),
        size: normalizeOptional(values.tireSize),
      }
    : null;

  // Part specifics are validated only for parts records; for other
  // categories the fields are hidden and the output carries `parts: null`.
  const isParts = values.category === 'parts';
  let partComponents: string[] = [];
  let partWork: PartWork | null = null;
  if (isParts) {
    // Selected catalog keys + the custom text the user typed — any one of
    // them satisfies the requirement; duplicates collapse on write.
    const customText = values.partCustom.trim();
    partComponents = [
      ...values.partComponents.map((c) => c.trim()).filter((c) => c !== ''),
      ...(customText !== '' ? [customText] : []),
    ];
    if (partComponents.length === 0) {
      errors.partComponents = 'required';
    }
    if (values.partWork === null) {
      errors.partWork = 'required';
    } else if (isMember(values.partWork, PART_WORKS)) {
      partWork = values.partWork;
    } else {
      errors.partWork = 'required';
    }
  }

  // Oil specifics are validated only for oil records; for other categories
  // the fields are hidden and the output carries `oil: null`.
  const isOil = values.category === 'oil';
  const litersText = values.oilLiters.trim();
  let liters: number | null = null;
  if (isOil && litersText) {
    const parsed = parseUserNumber(litersText);
    if (!Number.isFinite(parsed) || parsed < 0) {
      errors.oilLiters = 'invalidLiters';
    } else {
      liters = parsed;
    }
  }

  if (Object.keys(errors).length > 0) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      vehicleId,
      category: values.category as NewMaintenanceRecord['category'],
      performedAt,
      odometerKm,
      cost,
      provider: normalizeOptional(values.provider),
      atWorkshop: values.category === 'parts' ? values.atWorkshop : null,
      serviceLocation: values.serviceLocation,
      notes: normalizeOptional(values.notes),
      oil: isOil
        ? {
            // Viscosity codes are uppercase by convention (5W-30, 10W-40) —
            // normalize on save so casing typos don't split the history.
            oilType: normalizeOptional(values.oilType)?.toUpperCase() ?? null,
            // Legacy text passes through untouched — the checkbox is the only
            // filter input, and saving an old record must not lose it.
            oilFilter: normalizeOptional(values.oilFilter),
            oilFilterIncluded: values.oilFilterIncluded,
            liters,
          }
        : null,
      brakes,
      tires,
      parts: isParts ? { components: partComponents, work: partWork } : null,
    },
  };
}

/**
 * Pre-fill values for the edit flow, as strings the user sees. The canonical
 * odometer converts into the vehicle's preferred unit (same rounding rule as
 * the vehicle form); `performedAt` stays verbatim — it is already ISO-8601.
 */
export function maintenanceRecordToFormValues(
  record: MaintenanceRecord,
  distanceUnit: DistanceUnit,
): MaintenanceFormValues {
  return {
    category: record.category,
    performedAt: record.performedAt,
    odometer:
      record.odometerKm === null
        ? ''
        : convertOdometerText(String(record.odometerKm), 'km', distanceUnit),
    cost: record.cost === null ? '' : String(record.cost),
    provider: record.provider ?? '',
    // Three states preserved verbatim — a stored NULL pre-fills "not
    // specified" instead of collapsing to DIY.
    atWorkshop: record.atWorkshop,
    serviceLocation: record.serviceLocation,
    notes: record.notes ?? '',
    oilType: record.oil?.oilType ?? '',
    // Carried verbatim so saving preserves any legacy filter reference.
    oilFilter: record.oil?.oilFilter ?? '',
    // Checked when the flag says so, or when a pre-flag legacy record still
    // carries a filter reference. An explicit stored false stays unchecked.
    oilFilterIncluded:
      record.oil?.oilFilterIncluded ??
      (record.oil?.oilFilter != null && record.oil.oilFilter !== ''),
    oilLiters: record.oil?.liters == null ? '' : String(record.oil.liters),
    brakeWork: record.brakes?.work ?? [],
    brakeAxle: record.brakes?.axle ?? null,
    tireWork: record.tires?.work ?? [],
    tirePositions: record.tires?.positions ?? [],
    tireBrand: record.tires?.brand ?? '',
    tireSize: record.tires?.size ?? '',
    // Catalog keys go back to the chips; stored custom text lands in the
    // "Otra pieza" input (extras beyond the first join into one draft —
    // the input only ever produces a single custom part anyway).
    partComponents: (record.parts?.components ?? []).filter(isPartComponentKey),
    partCustom:
      (record.parts?.components ?? []).filter((c) => !isPartComponentKey(c)).join(', ') || '',
    partWork: record.parts?.work ?? null,
  };
}

export type MaintenanceSubmitResult =
  | { ok: true }
  | { ok: false; fieldErrors: Partial<Record<MaintenanceField, MaintenanceFieldError>> }
  | { ok: false; submitError: true };

/**
 * Validates the form and runs the caller's persistence step. Persistence
 * failures are caught, logged and reported as `submitError` so the screen
 * can show a translated message, keep every field the user typed and stay
 * open for a retry — without leaking raw errors.
 */
export async function submitMaintenanceForm(
  values: MaintenanceFormValues,
  vehicleId: number,
  distanceUnit: DistanceUnit,
  persist: (record: NewMaintenanceRecord) => void | Promise<void>,
  odometer?: { edited: boolean; originalKm: number | null },
): Promise<MaintenanceSubmitResult> {
  const validation = validateMaintenanceInput(values, vehicleId, distanceUnit);
  if (!validation.success) {
    return { ok: false, fieldErrors: validation.errors };
  }
  // Edit flow: when the user never touched the odometer text, keep the exact
  // canonical value instead of re-parsing the (rounded) pre-filled display.
  if (odometer && !odometer.edited) {
    validation.data.odometerKm = odometer.originalKm;
  }
  try {
    await persist(validation.data);
    return { ok: true };
  } catch (error) {
    console.error('Maintenance record save failed', error);
    return { ok: false, submitError: true };
  }
}
