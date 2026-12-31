import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { CalendarPicker } from '@/components/calendar-picker';
import { filterSuggestions } from '@/components/form-field';
import {
  MintFieldRow,
  MintTextArea,
  MintValueButton,
  MintValueInput,
} from '@/components/mint-field';
import { OptionRow } from '@/components/option-row';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { BrakeAxleChips, BrakeWorkChips } from '@/features/maintenance/brake-fields';
import { OIL_VISCOSITIES } from '@/features/maintenance/oil-viscosities';
import { listUsedTireBrands } from '@/features/maintenance/repository';
import { TIRE_BRANDS } from '@/features/maintenance/tire-brands';
import { mergeSuggestions } from '@/features/vehicles/vehicle-catalog';
import {
  TirePositionSelector,
  TireSizeInput,
  TireWorkChips,
  displayTireBrand,
} from '@/features/maintenance/tire-fields';
import { CURRENCY_SYMBOLS, useCurrency } from '@/lib/currency';
import { isIsoDateShape } from '@/lib/date-iso';
import { formatCalendarDate, groupAmountInput } from '@/lib/format';
import {
  MAINTENANCE_CATEGORIES,
  type MaintenanceCategory,
  type NewMaintenanceRecord,
} from '@/features/maintenance/types';
import {
  submitMaintenanceForm,
  type MaintenanceField,
  type MaintenanceFormValues,
} from '@/features/maintenance/validation';
import type { DistanceUnit } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';
import { groupOdometerInput } from '@/features/vehicles/units';

export interface MaintenanceFormProps {
  /** Active vehicle the record belongs to. */
  vehicleId: number;
  /** Vehicle's preferred unit — odometer is entered in it, stored as km. */
  distanceUnit: DistanceUnit;
  /** Pre-filled values for the edit flow; strings as the user sees them. */
  initial?: Partial<MaintenanceFormValues>;
  /**
   * When the category comes from the navigation context (e.g. the Aceite
   * screen's "Registrar cambio"), the category chips are hidden and the date
   * field moves into the details card.
   */
  categoryLocked?: boolean;
  /**
   * Canonical odometer already stored for the record being edited. When the
   * user never edits the odometer text, this exact value is kept instead of
   * re-parsing the (rounded) display text.
   */
  canonicalOdometerKm?: number | null;
  submitLabel: string;
  onSubmit: (record: NewMaintenanceRecord) => void | Promise<void>;
  /** When set, renders the outline Cancelar button under Guardar. */
  onCancel?: () => void;
  /** Reports whenever the form gains or loses unsaved changes (dirty state). */
  onDirtyChange?: (dirty: boolean) => void;
}

const CATEGORY_ICONS: Partial<Record<MaintenanceCategory, AppIconName>> = {
  oil: 'oil',
  brakes: 'brakes',
  tires: 'tires',
  parts: 'gear',
  inspection: 'workshop',
  other: 'wrench',
};

/**
 * Categories offered when creating a record — the four live product
 * categories. `inspection` is legacy-only: it never opens for new records,
 * and an existing `inspection`/`other` record keeps its category selectable
 * while editing so it is never recategorized silently.
 */
const SELECTABLE_CATEGORIES: MaintenanceCategory[] = MAINTENANCE_CATEGORIES.filter(
  (category) => category !== 'inspection',
);

/**
 * Workshop choice for `parts` records — a tri-state mapped onto the nullable
 * `atWorkshop` value: workshop → true, self → false, unset → null.
 */
type WorkshopChoice = 'workshop' | 'self' | 'unset';
const WORKSHOP_CHOICES: { value: WorkshopChoice; atWorkshop: boolean | null }[] = [
  { value: 'workshop', atWorkshop: true },
  { value: 'self', atWorkshop: false },
  { value: 'unset', atWorkshop: null },
];

const DEFAULTS: MaintenanceFormValues = {
  category: 'oil',
  performedAt: '',
  odometer: '',
  cost: '',
  provider: '',
  atWorkshop: null,
  notes: '',
  oilType: '',
  oilFilter: '',
  oilFilterIncluded: false,
  oilLiters: '',
  brakeWork: [],
  brakeAxle: null,
  tireWork: [],
  tirePositions: [],
  tireBrand: '',
  tireSize: '',
};

export function MaintenanceForm({
  vehicleId,
  distanceUnit,
  initial,
  categoryLocked,
  canonicalOdometerKm,
  submitLabel,
  onSubmit,
  onCancel,
  onDirtyChange,
}: MaintenanceFormProps) {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const currency = useCurrency();
  const [values, setValues] = useState<MaintenanceFormValues>({ ...DEFAULTS, ...initial });
  const [errors, setErrors] = useState<Partial<Record<MaintenanceField, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [odometerEdited, setOdometerEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [datePickerOpen, setDatePickerOpen] = useState(false);
  const [oilTypeFocused, setOilTypeFocused] = useState(false);
  const [tireBrandFocused, setTireBrandFocused] = useState(false);
  const [usedTireBrands, setUsedTireBrands] = useState<string[]>([]);
  const [odometerFocused, setOdometerFocused] = useState(false);
  const [costFocused, setCostFocused] = useState(false);
  const [litersFocused, setLitersFocused] = useState(false);

  // Dirty = any field differs from the seeded initial values — the screens
  // use it to gate exits behind a discard confirmation.
  const dirty = JSON.stringify(values) !== JSON.stringify({ ...DEFAULTS, ...initial });
  useEffect(() => {
    onDirtyChange?.(dirty);
  }, [dirty, onDirtyChange]);

  const set = <K extends keyof MaintenanceFormValues>(key: K, value: MaintenanceFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setSubmitError(null);
  };

  const errorFor = (field: MaintenanceField) => errors[field] ?? null;

  const fieldErrorText = (field: MaintenanceField) =>
    errors[field] ? (
      <ThemedText type="small" style={styles.fieldError}>
        {errors[field]}
      </ThemedText>
    ) : null;

  const dateRow = (
    <View>
      <MintFieldRow icon="calendarBold" label={`${t('maintenance.date')}:`}>
        <MintValueButton
          onPress={() => setDatePickerOpen(true)}
          accessibilityLabel={t('maintenance.datePickerLabel')}
          text={
            isIsoDateShape(values.performedAt)
              ? formatCalendarDate(values.performedAt, language)
              : values.performedAt || t('maintenance.dateSelect')
          }
          muted={!isIsoDateShape(values.performedAt)}
        />
      </MintFieldRow>
      {fieldErrorText('performedAt')}
    </View>
  );

  // Tire-brand autocomplete: brands the user already saved (most-used first)
  // lead the catalog list; a DB failure just falls back to the bundled
  // catalog — never blocks the form.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => listUsedTireBrands(getDatabase()))
      .then((brands) => {
        if (!cancelled) setUsedTireBrands(brands);
      })
      .catch((error) => {
        console.error('Tire-brand suggestions could not be loaded', error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const oilTypeSuggestions = oilTypeFocused
    ? filterSuggestions([...OIL_VISCOSITIES], values.oilType)
    : [];
  const tireBrandCandidates = useMemo(
    () => mergeSuggestions(usedTireBrands.map(displayTireBrand), TIRE_BRANDS),
    [usedTireBrands],
  );
  const tireBrandSuggestions = tireBrandFocused
    ? filterSuggestions(tireBrandCandidates, values.tireBrand)
    : [];

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitMaintenanceForm(values, vehicleId, distanceUnit, onSubmit, {
        edited: odometerEdited,
        originalKm: canonicalOdometerKm ?? null,
      });
      if (result.ok) {
        setErrors({});
      } else if ('fieldErrors' in result && result.fieldErrors) {
        setErrors(
          Object.fromEntries(
            Object.entries(result.fieldErrors).map(([field, code]) => [
              field,
              t(`validation.${code}`),
            ]),
          ),
        );
      } else {
        setSubmitError(t('maintenance.saveError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const oilFields = (
    <>
      <View>
        <MintFieldRow icon="oilBold" iconSize={34} label={`${t('maintenance.oilTypeLabel')}:`}>
          <MintValueInput
            value={values.oilType}
            onChangeText={(v) => set('oilType', v)}
            accessibilityLabel={t('maintenance.oilTypeLabel')}
            onFocus={() => setOilTypeFocused(true)}
            // Delayed blur: a tap on a suggestion must reach the Pressable
            // before the list unmounts (Android fires blur first).
            onBlur={() => setTimeout(() => setOilTypeFocused(false), 150)}
          />
        </MintFieldRow>
        {oilTypeSuggestions.length > 0 ? (
          <View style={styles.suggestionBox}>
            {oilTypeSuggestions.map((item, index) => (
              <Pressable
                key={item}
                onPress={() => set('oilType', item)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.suggestionRow,
                  index > 0 && styles.suggestionDivider,
                  pressed && styles.suggestionPressed,
                ]}
              >
                <ThemedText type="small">{item}</ThemedText>
              </Pressable>
            ))}
          </View>
        ) : null}
        {fieldErrorText('oilType')}
      </View>
      <Pressable
        onPress={() => set('oilFilterIncluded', !values.oilFilterIncluded)}
        accessibilityRole="checkbox"
        accessibilityState={{ checked: values.oilFilterIncluded }}
        style={({ pressed }) => [styles.checkboxRow, pressed && styles.pressed]}
      >
        <AppIcon name="oilFilterBold" size={28} color={MotorColors.actionDark} />
        <ThemedText type="smallBold" style={styles.checkboxLabel}>
          {t('maintenance.oilFilterIncluded')}
        </ThemedText>
        <View style={[styles.checkboxBox, values.oilFilterIncluded && styles.checkboxBoxChecked]}>
          {values.oilFilterIncluded ? (
            <ThemedText type="smallBold" style={styles.checkboxMark}>
              {'✓'}
            </ThemedText>
          ) : null}
        </View>
      </Pressable>
      <View>
        <MintFieldRow icon="oilDropBold" label={`${t('maintenance.quantity')}:`}>
          <MintValueInput
            value={litersFocused ? values.oilLiters : groupAmountInput(values.oilLiters, language)}
            onChangeText={(v) => set('oilLiters', v)}
            keyboardType="decimal-pad"
            selectTextOnFocus
            unit="L"
            accessibilityLabel={t('maintenance.quantity')}
            onFocus={() => setLitersFocused(true)}
            onBlur={() => setLitersFocused(false)}
          />
        </MintFieldRow>
        {fieldErrorText('oilLiters')}
      </View>
    </>
  );

  const brakesFields = (
    <>
      <BrakeWorkChips value={values.brakeWork} onChange={(work) => set('brakeWork', work)} />
      <BrakeAxleChips value={values.brakeAxle} onChange={(axle) => set('brakeAxle', axle)} />
    </>
  );

  // Tires order per the approved mockup: Qué se hizo → Ubicación →
  // Detalles (Marca y modelo, Medida); Coste/Proveedor follow after.
  const tiresFields = (
    <>
      <TireWorkChips value={values.tireWork} onChange={(work) => set('tireWork', work)} />
      <TirePositionSelector
        value={values.tirePositions}
        onChange={(positions) => set('tirePositions', positions)}
      />
      <View>
        <MintFieldRow icon="tires" label={`${t('maintenance.tireBrandLabel')}:`}>
          <MintValueInput
            value={values.tireBrand}
            onChangeText={(v) => set('tireBrand', v)}
            placeholder={t('maintenance.tireBrandPlaceholder')}
            accessibilityLabel={t('maintenance.tireBrandLabel')}
            onFocus={() => setTireBrandFocused(true)}
            onBlur={() => setTimeout(() => setTireBrandFocused(false), 150)}
          />
        </MintFieldRow>
        {tireBrandSuggestions.length > 0 ? (
          <View style={styles.suggestionBox}>
            {tireBrandSuggestions.map((item, index) => (
              <Pressable
                key={item}
                onPress={() => set('tireBrand', item)}
                accessibilityRole="button"
                style={({ pressed }) => [
                  styles.suggestionRow,
                  index > 0 && styles.suggestionDivider,
                  pressed && styles.suggestionPressed,
                ]}
              >
                <ThemedText type="small">{item}</ThemedText>
              </Pressable>
            ))}
          </View>
        ) : null}
      </View>
      <View>
        <MintFieldRow icon="ruler" label={`${t('maintenance.tireSizeLabel')}:`}>
          <TireSizeInput
            value={values.tireSize}
            onChange={(v) => set('tireSize', v)}
            accessibilityLabel={t('maintenance.tireSizeLabel')}
          />
        </MintFieldRow>
      </View>
    </>
  );

  const workshopRow = (
    <OptionRow<WorkshopChoice>
      label={t('maintenance.atWorkshop')}
      icon={<AppIcon name="workshop" size={18} />}
      options={WORKSHOP_CHOICES.map((choice) => ({
        value: choice.value,
        label: t(`maintenance.atWorkshopChoices.${choice.value}`),
      }))}
      selected={
        WORKSHOP_CHOICES.find((choice) => choice.atWorkshop === values.atWorkshop)?.value ?? 'unset'
      }
      onSelect={(choice) =>
        set('atWorkshop', WORKSHOP_CHOICES.find((c) => c.value === choice)?.atWorkshop ?? null)
      }
      error={errorFor('atWorkshop')}
    />
  );

  const providerField = (
    <View>
      <MintFieldRow icon="workshopBold" label={`${t('maintenance.providerLabel')}:`}>
        <MintValueInput
          value={values.provider}
          onChangeText={(v) => set('provider', v)}
          accessibilityLabel={t('maintenance.providerLabel')}
        />
      </MintFieldRow>
      {fieldErrorText('provider')}
    </View>
  );

  const costField = (
    <View>
      <MintFieldRow icon="coinsBold" label={`${t('maintenance.cost')}:`}>
        <MintValueInput
          value={costFocused ? values.cost : groupAmountInput(values.cost, language)}
          onChangeText={(v) => set('cost', v)}
          keyboardType="decimal-pad"
          selectTextOnFocus
          unit={CURRENCY_SYMBOLS[currency]}
          accessibilityLabel={t('maintenance.cost')}
          onFocus={() => setCostFocused(true)}
          onBlur={() => setCostFocused(false)}
        />
      </MintFieldRow>
      {fieldErrorText('cost')}
    </View>
  );

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.form}
      keyboardShouldPersistTaps="handled"
    >
      {categoryLocked ? null : (
        <View style={styles.card}>
          <OptionRow<MaintenanceCategory>
            label={t('maintenance.category')}
            options={(SELECTABLE_CATEGORIES.includes(values.category as MaintenanceCategory)
              ? SELECTABLE_CATEGORIES
              : [...SELECTABLE_CATEGORIES, values.category as MaintenanceCategory]
            ).map((v) => ({
              value: v,
              label: t(`maintenance.categories.${v}`),
              icon: CATEGORY_ICONS[v] ? <AppIcon name={CATEGORY_ICONS[v]!} size={16} /> : undefined,
            }))}
            selected={values.category as MaintenanceCategory}
            onSelect={(v) => set('category', v)}
            error={errorFor('category')}
          />
          {dateRow}
        </View>
      )}

      <View style={styles.card}>
        {categoryLocked ? (
          <View style={styles.hero}>
            {CATEGORY_ICONS[values.category as MaintenanceCategory] ? (
              <View style={[styles.heroBadge, values.category === 'oil' && styles.heroBadgeOil]}>
                <AppIcon
                  name={CATEGORY_ICONS[values.category as MaintenanceCategory]!}
                  size={64}
                  color={values.category === 'oil' ? MotorColors.warning : MotorColors.petroleum}
                />
              </View>
            ) : null}
            <ThemedText type="default" style={styles.heroTitle}>
              {values.category === 'oil'
                ? t('maintenance.sectionOil')
                : t(`maintenance.categories.${values.category}`)}
            </ThemedText>
          </View>
        ) : (
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {t('maintenance.sectionDetails')}
          </ThemedText>
        )}
        {categoryLocked ? dateRow : null}
        <View>
          <MintFieldRow icon="odometer" label={`${t('maintenance.odometerLabel')}:`}>
            <MintValueInput
              value={
                odometerFocused ? values.odometer : groupOdometerInput(values.odometer, language)
              }
              onChangeText={(v) => {
                set('odometer', v.replace(/\D/g, ''));
                setOdometerEdited(true);
              }}
              keyboardType="decimal-pad"
              selectTextOnFocus
              unit={t(distanceUnit === 'mi' ? 'units.mile' : 'units.kilometer')}
              accessibilityLabel={t('maintenance.odometerLabel')}
              onFocus={() => setOdometerFocused(true)}
              onBlur={() => setOdometerFocused(false)}
            />
          </MintFieldRow>
          {fieldErrorText('odometer')}
        </View>
        {values.category === 'oil' ? oilFields : null}
        {values.category === 'brakes' ? brakesFields : null}
        {values.category === 'tires' ? tiresFields : null}
        {values.category === 'parts' ? workshopRow : null}
        {/* Brakes/tires order per the approved mockups: Coste → Proveedor. */}
        {values.category === 'brakes' || values.category === 'tires' ? (
          <>
            {costField}
            {providerField}
          </>
        ) : (
          <>
            {providerField}
            {costField}
          </>
        )}
        <View style={styles.notesBlock}>
          <View style={styles.notesLabelRow}>
            <AppIcon name="documentBold" size={28} color={MotorColors.actionDark} />
            <ThemedText type="default" style={styles.fieldLabel}>
              {t('maintenance.notes')}
            </ThemedText>
          </View>
          <MintTextArea
            value={values.notes}
            onChangeText={(v) => set('notes', v)}
            placeholder={t('maintenance.notesPlaceholder')}
            accessibilityLabel={t('maintenance.notes')}
          />
        </View>

        {submitError ? (
          <ThemedText type="small" style={styles.submitError}>
            {submitError}
          </ThemedText>
        ) : null}
        <Pressable
          onPress={submit}
          disabled={submitting}
          accessibilityRole="button"
          accessibilityState={{ busy: submitting }}
          style={({ pressed }) => [
            styles.submit,
            pressed && styles.pressed,
            submitting && styles.submitDisabled,
          ]}
        >
          {submitting ? (
            <ActivityIndicator color={MotorColors.surface} size="small" />
          ) : (
            <>
              <ThemedText type="smallBold" style={styles.saveMark}>
                {'✓'}
              </ThemedText>
              <ThemedText type="smallBold" style={styles.submitText}>
                {submitLabel}
              </ThemedText>
            </>
          )}
        </Pressable>
        {onCancel ? (
          <Pressable
            onPress={onCancel}
            accessibilityRole="button"
            style={({ pressed }) => [styles.cancelButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.cancelText}>
              {t('common.cancel')}
            </ThemedText>
          </Pressable>
        ) : null}
      </View>

      <CalendarPicker
        visible={datePickerOpen}
        value={values.performedAt}
        onSelect={(isoDate) => {
          set('performedAt', isoDate);
          setDatePickerOpen(false);
        }}
        onCancel={() => setDatePickerOpen(false)}
      />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: {
    flex: 1,
  },
  form: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.three,
  },
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.two + Spacing.half,
    ...Shadows.card,
  },
  fieldLabel: {
    color: MotorColors.text,
    fontWeight: 700,
  },
  fieldError: {
    color: MotorColors.error,
    textAlign: 'right',
  },
  suggestionBox: {
    marginTop: Spacing.one,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    overflow: 'hidden',
  },
  suggestionRow: {
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.two,
  },
  suggestionDivider: {
    borderTopWidth: 1,
    borderTopColor: MotorColors.border,
  },
  suggestionPressed: {
    backgroundColor: 'rgba(11, 143, 135, 0.12)',
  },
  notesBlock: {
    gap: Spacing.two,
  },
  notesLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  hero: {
    alignItems: 'center',
    gap: Spacing.two,
    paddingVertical: Spacing.one,
  },
  heroTitle: {
    color: MotorColors.text,
    fontSize: 22,
    fontWeight: 700,
    textAlign: 'center',
  },
  heroBadge: {
    width: 76,
    height: 76,
    borderRadius: Radii.card,
    backgroundColor: `${MotorColors.action}14`,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroBadgeOil: {
    backgroundColor: `${MotorColors.warning}26`,
  },
  sectionTitle: {
    color: MotorColors.text,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
    // Its touch-target height adds air vs the neighbouring inputs — pull it up.
    marginTop: -Spacing.two,
    marginBottom: -Spacing.two,
  },
  checkboxLabel: {
    color: MotorColors.text,
  },
  checkboxBox: {
    width: 24,
    height: 24,
    borderRadius: Radii.small,
    borderWidth: 2,
    borderColor: MotorColors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxBoxChecked: {
    backgroundColor: MotorColors.action,
    borderColor: MotorColors.action,
  },
  checkboxMark: {
    color: MotorColors.surface,
    fontSize: 14,
    lineHeight: 16,
  },
  pressed: {
    opacity: 0.65,
  },
  submit: {
    flexDirection: 'row',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    backgroundColor: MotorColors.action,
    ...Shadows.card,
  },
  saveMark: {
    color: MotorColors.surface,
    fontSize: 16,
  },
  cancelButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    borderRadius: Radii.medium,
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
  },
  cancelText: {
    color: MotorColors.petroleum,
  },
  submitDisabled: {
    opacity: 0.7,
  },
  submitText: {
    color: MotorColors.surface,
  },
  submitError: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
