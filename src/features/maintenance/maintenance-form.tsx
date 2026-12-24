import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { FormField } from '@/components/form-field';
import { OptionRow } from '@/components/option-row';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { MAINTENANCE_CATEGORIES, type NewMaintenanceRecord } from '@/features/maintenance/types';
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

const DEFAULTS: MaintenanceFormValues = {
  category: 'oil',
  performedAt: '',
  odometer: '',
  cost: '',
  provider: '',
  notes: '',
  oilType: '',
  oilFilter: '',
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
        <OptionRow<(typeof MAINTENANCE_CATEGORIES)[number]>
          label={t('maintenance.category')}
          options={MAINTENANCE_CATEGORIES.map((v) => ({
            value: v,
            label: t(`maintenance.categories.${v}`),
          }))}
          selected={values.category as (typeof MAINTENANCE_CATEGORIES)[number]}
          onSelect={(v) => set('category', v)}
          error={errorFor('category')}
        />
        <FormField
          label={t('maintenance.date')}
          value={values.performedAt}
          onChangeText={(v) => set('performedAt', v)}
          placeholder="YYYY-MM-DD"
          keyboardType={Platform.select({
            ios: 'numbers-and-punctuation',
            default: 'default',
          })}
          maxLength={10}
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
          error={errorFor('odometer')}
        />
        <FormField
          label={t('maintenance.cost')}
          value={values.cost}
          onChangeText={(v) => set('cost', v)}
          keyboardType="decimal-pad"
          error={errorFor('cost')}
        />
        <FormField
          label={t('maintenance.provider')}
          value={values.provider}
          onChangeText={(v) => set('provider', v)}
          error={errorFor('provider')}
        />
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
          />
          <FormField
            label={t('maintenance.oilFilter')}
            value={values.oilFilter}
            onChangeText={(v) => set('oilFilter', v)}
            error={errorFor('oilFilter')}
          />
          <FormField
            label={t('maintenance.oilLiters')}
            value={values.oilLiters}
            onChangeText={(v) => set('oilLiters', v)}
            keyboardType="decimal-pad"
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
  pressed: {
    opacity: 0.85,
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
