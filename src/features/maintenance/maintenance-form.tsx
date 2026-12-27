import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { DateField } from '@/components/date-field';
import { FormField } from '@/components/form-field';
import { OptionRow } from '@/components/option-row';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { OIL_VISCOSITIES } from '@/features/maintenance/oil-viscosities';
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

export interface MaintenanceFormProps {
  /** Active vehicle the record belongs to. */
  vehicleId: number;
  /** Vehicle's preferred unit — odometer is entered in it, stored as km. */
  distanceUnit: DistanceUnit;
  /** Pre-filled values for the edit flow; strings as the user sees them. */
  initial?: Partial<MaintenanceFormValues>;
  /**
   * Canonical odometer already stored for the record being edited. When the
   * user never edits the odometer text, this exact value is kept instead of
   * re-parsing the (rounded) display text.
   */
  canonicalOdometerKm?: number | null;
  submitLabel: string;
  onSubmit: (record: NewMaintenanceRecord) => void | Promise<void>;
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
};

export function MaintenanceForm({
  vehicleId,
  distanceUnit,
  initial,
  canonicalOdometerKm,
  submitLabel,
  onSubmit,
}: MaintenanceFormProps) {
  const { t } = useTranslation();
  const [values, setValues] = useState<MaintenanceFormValues>({ ...DEFAULTS, ...initial });
  const [errors, setErrors] = useState<Partial<Record<MaintenanceField, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [odometerEdited, setOdometerEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof MaintenanceFormValues>(key: K, value: MaintenanceFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setSubmitError(null);
  };

  const errorFor = (field: MaintenanceField) => errors[field] ?? null;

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

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.form}
      keyboardShouldPersistTaps="handled"
    >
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
        <DateField
          label={t('maintenance.date')}
          value={values.performedAt}
          onChange={(v) => set('performedAt', v)}
          error={errorFor('performedAt')}
        />
      </View>

      <View style={styles.card}>
        <ThemedText type="smallBold" style={styles.sectionTitle}>
          {t('maintenance.sectionDetails')}
        </ThemedText>
        <FormField
          label={t('maintenance.odometer', {
            unit: t(distanceUnit === 'km' ? 'units.kilometer' : 'units.mile'),
          })}
          value={values.odometer}
          onChangeText={(v) => {
            set('odometer', v);
            setOdometerEdited(true);
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          error={errorFor('odometer')}
        />
        <FormField
          label={t('maintenance.cost')}
          value={values.cost}
          onChangeText={(v) => set('cost', v)}
          keyboardType="decimal-pad"
          selectTextOnFocus
          error={errorFor('cost')}
        />
        <FormField
          label={t('maintenance.provider')}
          value={values.provider}
          onChangeText={(v) => set('provider', v)}
          error={errorFor('provider')}
        />
        {values.category === 'parts' ? (
          <OptionRow<WorkshopChoice>
            label={t('maintenance.atWorkshop')}
            icon={<AppIcon name="workshop" size={18} />}
            options={WORKSHOP_CHOICES.map((choice) => ({
              value: choice.value,
              label: t(`maintenance.atWorkshopChoices.${choice.value}`),
            }))}
            selected={
              WORKSHOP_CHOICES.find((choice) => choice.atWorkshop === values.atWorkshop)?.value ??
              'unset'
            }
            onSelect={(choice) =>
              set(
                'atWorkshop',
                WORKSHOP_CHOICES.find((c) => c.value === choice)?.atWorkshop ?? null,
              )
            }
            error={errorFor('atWorkshop')}
          />
        ) : null}
      </View>

      {values.category === 'oil' ? (
        <View style={styles.card}>
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {t('maintenance.sectionOil')}
          </ThemedText>
          <FormField
            label={t('maintenance.oilType')}
            value={values.oilType}
            onChangeText={(v) => set('oilType', v)}
            error={errorFor('oilType')}
            suggestions={[...OIL_VISCOSITIES]}
          />
          <Pressable
            onPress={() => set('oilFilterIncluded', !values.oilFilterIncluded)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: values.oilFilterIncluded }}
            style={({ pressed }) => [styles.checkboxRow, pressed && styles.pressed]}
          >
            <View style={styles.checkboxIcon}>
              <AppIcon name="oilFilter" size={18} />
            </View>
            <ThemedText type="smallBold" style={styles.checkboxLabel}>
              {t('maintenance.oilFilterIncluded')}
            </ThemedText>
            <View
              style={[styles.checkboxBox, values.oilFilterIncluded && styles.checkboxBoxChecked]}
            >
              {values.oilFilterIncluded ? (
                <ThemedText type="smallBold" style={styles.checkboxMark}>
                  {'✓'}
                </ThemedText>
              ) : null}
            </View>
          </Pressable>
          <FormField
            label={t('maintenance.oilLiters')}
            value={values.oilLiters}
            onChangeText={(v) => set('oilLiters', v)}
            keyboardType="decimal-pad"
            selectTextOnFocus
            error={errorFor('oilLiters')}
          />
        </View>
      ) : null}

      <View style={styles.card}>
        <FormField
          label={t('maintenance.notes')}
          value={values.notes}
          onChangeText={(v) => set('notes', v)}
          multiline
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
          <ThemedText type="smallBold" style={styles.submitText}>
            {submitLabel}
          </ThemedText>
        )}
      </Pressable>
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
    gap: Spacing.three,
    ...Shadows.card,
  },
  sectionTitle: {
    color: MotorColors.text,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
    minHeight: MinTouchTarget,
  },
  checkboxIcon: {
    width: 24,
    alignItems: 'center',
  },
  checkboxLabel: {
    flex: 1,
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
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: MinTouchTarget,
    backgroundColor: MotorColors.action,
    ...Shadows.card,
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
