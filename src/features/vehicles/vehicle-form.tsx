import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';

import { FormField } from '@/components/form-field';
import { OptionRow } from '@/components/option-row';
import { ThemedText } from '@/components/themed-text';
import { MotorColors, Spacing } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';
import {
  DISTANCE_UNITS,
  FUEL_TYPES,
  VEHICLE_TYPES,
  type DistanceUnit,
  type FuelType,
  type NewVehicle,
  type VehicleType,
} from '@/features/vehicles/types';
import { convertOdometerText } from '@/features/vehicles/units';
import {
  submitVehicleForm,
  type VehicleField,
  type VehicleFormValues,
} from '@/features/vehicles/validation';

export interface VehicleFormProps {
  /** Pre-filled values for the edit flow; strings as the user sees them. */
  initial?: Partial<VehicleFormValues>;
  /**
   * Canonical odometer already stored for the vehicle being edited. When the
   * user never edits the odometer text, this exact value is kept instead of
   * re-parsing the (rounded) display text.
   */
  canonicalOdometerKm?: number;
  submitLabel: string;
  onSubmit: (vehicle: NewVehicle) => void | Promise<void>;
}

const DEFAULTS: VehicleFormValues = {
  vehicleType: 'car',
  make: '',
  model: '',
  year: '',
  engine: '',
  fuelType: 'petrol',
  odometer: '',
  preferredDistanceUnit: 'km',
  photoUri: null,
  notes: null,
};

export function VehicleForm({
  initial,
  canonicalOdometerKm,
  submitLabel,
  onSubmit,
}: VehicleFormProps) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [values, setValues] = useState<VehicleFormValues>({ ...DEFAULTS, ...initial });
  const [errors, setErrors] = useState<Partial<Record<VehicleField, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [odometerEdited, setOdometerEdited] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const set = <K extends keyof VehicleFormValues>(key: K, value: VehicleFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setSubmitError(null);
  };

  const errorFor = (field: VehicleField) => errors[field] ?? null;

  const submit = async () => {
    setSubmitting(true);
    setSubmitError(null);
    try {
      const result = await submitVehicleForm(values, onSubmit, {
        edited: odometerEdited,
        originalOdometerKm: canonicalOdometerKm ?? null,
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
        setSubmitError(t('vehicles.saveError'));
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <ScrollView contentContainerStyle={styles.form} keyboardShouldPersistTaps="handled">
      <OptionRow<VehicleType>
        label={t('vehicles.type')}
        options={VEHICLE_TYPES.map((v) => ({ value: v, label: t(`vehicles.${v}`) }))}
        selected={values.vehicleType as VehicleType}
        onSelect={(v) => set('vehicleType', v)}
        error={errorFor('vehicleType')}
      />
      <FormField
        label={t('vehicles.make')}
        value={values.make}
        onChangeText={(v) => set('make', v)}
        error={errorFor('make')}
      />
      <FormField
        label={t('vehicles.model')}
        value={values.model}
        onChangeText={(v) => set('model', v)}
        error={errorFor('model')}
      />
      <FormField
        label={t('vehicles.year')}
        value={values.year}
        onChangeText={(v) => set('year', v)}
        keyboardType="number-pad"
        error={errorFor('year')}
      />
      <FormField
        label={t('vehicles.engine')}
        value={values.engine}
        onChangeText={(v) => set('engine', v)}
        error={errorFor('engine')}
      />
      <OptionRow<FuelType>
        label={t('vehicles.fuelType')}
        options={FUEL_TYPES.map((v) => ({ value: v, label: t(`vehicles.fuels.${v}`) }))}
        selected={values.fuelType as FuelType}
        onSelect={(v) => set('fuelType', v)}
        error={errorFor('fuelType')}
      />
      <OptionRow<DistanceUnit>
        label={t('vehicles.distanceUnit')}
        options={DISTANCE_UNITS.map((v) => ({
          value: v,
          label: t(v === 'km' ? 'units.kilometres' : 'units.miles'),
        }))}
        selected={values.preferredDistanceUnit as DistanceUnit}
        onSelect={(v) => {
          setValues((prev) => ({
            ...prev,
            preferredDistanceUnit: v,
            odometer: convertOdometerText(
              prev.odometer,
              prev.preferredDistanceUnit as DistanceUnit,
              v,
            ),
          }));
          setSubmitError(null);
        }}
        error={errorFor('preferredDistanceUnit')}
      />
      <FormField
        label={t('vehicles.currentOdometer')}
        value={values.odometer}
        onChangeText={(v) => {
          set('odometer', v);
          setOdometerEdited(true);
        }}
        keyboardType="decimal-pad"
        error={errorFor('odometer')}
      />
      <FormField
        label={t('vehicles.notes')}
        value={values.notes ?? ''}
        onChangeText={(v) => set('notes', v)}
        multiline
      />

      {submitError ? (
        <ThemedText type="small" style={styles.submitError}>
          {submitError}
        </ThemedText>
      ) : null}
      <Pressable
        onPress={submit}
        disabled={submitting}
        accessibilityRole="button"
        style={[styles.submit, { backgroundColor: theme.backgroundSelected }]}
      >
        <ThemedText type="smallBold">{submitLabel}</ThemedText>
      </Pressable>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  form: {
    gap: Spacing.three,
    paddingVertical: Spacing.three,
  },
  submit: {
    borderRadius: Spacing.three,
    alignItems: 'center',
    paddingVertical: Spacing.three,
  },
  submitError: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
