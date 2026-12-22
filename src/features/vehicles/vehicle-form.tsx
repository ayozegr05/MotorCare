import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { FormField } from '@/components/form-field';
import { OptionRow } from '@/components/option-row';
import { ThemedText } from '@/components/themed-text';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import {
  DISTANCE_UNITS,
  FUEL_TYPES,
  VEHICLE_TYPES,
  type DistanceUnit,
  type FuelType,
  type NewVehicle,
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

  const typeError = errorFor('vehicleType');

  return (
    <ScrollView
      style={styles.scroll}
      contentContainerStyle={styles.form}
      keyboardShouldPersistTaps="handled"
    >
      <View style={styles.card}>
        <View style={styles.fieldGroup}>
          <ThemedText type="smallBold" style={styles.label}>
            {t('vehicles.type')}
          </ThemedText>
          <View style={styles.typeOptions}>
            {VEHICLE_TYPES.map((vehicleType) => {
              const active = values.vehicleType === vehicleType;
              return (
                <Pressable
                  key={vehicleType}
                  onPress={() => set('vehicleType', vehicleType)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: active }}
                  style={({ pressed }) => [
                    styles.typeOption,
                    active && styles.typeOptionSelected,
                    pressed && styles.pressed,
                  ]}
                >
                  <VehicleIcon
                    variant={vehicleType}
                    size={30}
                    color={active ? MotorColors.action : MotorColors.petroleum}
                  />
                  <ThemedText
                    type="smallBold"
                    style={[styles.typeOptionText, active && styles.typeOptionTextSelected]}
                  >
                    {t(`vehicles.${vehicleType}`)}
                  </ThemedText>
                </Pressable>
              );
            })}
          </View>
          {typeError ? (
            <ThemedText type="small" style={styles.errorText}>
              {typeError}
            </ThemedText>
          ) : null}
        </View>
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
      </View>

      <View style={styles.card}>
        <ThemedText type="smallBold" style={styles.sectionTitle}>
          {t('vehicles.sectionFuelDistance')}
        </ThemedText>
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
      </View>

      <View style={styles.card}>
        <FormField
          label={t('vehicles.notes')}
          value={values.notes ?? ''}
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
  fieldGroup: {
    gap: Spacing.two,
  },
  label: {
    color: MotorColors.text,
  },
  typeOptions: {
    flexDirection: 'row',
    gap: Spacing.two,
  },
  typeOption: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingVertical: Spacing.two,
    minHeight: MinTouchTarget,
  },
  typeOptionSelected: {
    borderColor: MotorColors.action,
    backgroundColor: `${MotorColors.action}1F`,
  },
  typeOptionText: {
    color: MotorColors.text,
  },
  typeOptionTextSelected: {
    color: MotorColors.action,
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
  errorText: {
    color: MotorColors.error,
  },
});
