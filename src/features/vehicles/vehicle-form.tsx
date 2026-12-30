import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { FormField } from '@/components/form-field';
import { OptionRow } from '@/components/option-row';
import { ThemedText } from '@/components/themed-text';
import { VehicleIcon } from '@/components/vehicle-icon';
import { FontSize, MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { listUsedMakeModels, type UsedMakeModel } from '@/features/vehicles/repository';
import {
  catalogMakesFor,
  catalogModelsFor,
  mergeSuggestions,
  normalizeForMatch,
} from '@/features/vehicles/vehicle-catalog';
import {
  DISTANCE_UNITS,
  FUEL_TYPES,
  VEHICLE_TYPES,
  type DistanceUnit,
  type FuelType,
  type NewVehicle,
} from '@/features/vehicles/types';
import { convertOdometerText, groupOdometerInput } from '@/features/vehicles/units';
import type { AppLanguage } from '@/i18n';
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
  /**
   * Extra sections rendered between the last card and the submit button. A
   * function child receives the live form values (e.g. to reflect the
   * currently selected distance unit).
   */
  children?: ReactNode | ((values: VehicleFormValues) => ReactNode);
  /** Content rendered after the submit button (e.g. a secondary action). */
  footer?: ReactNode;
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
  children,
  footer,
}: VehicleFormProps) {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const [values, setValues] = useState<VehicleFormValues>({ ...DEFAULTS, ...initial });
  const [errors, setErrors] = useState<Partial<Record<VehicleField, string>>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [odometerEdited, setOdometerEdited] = useState(false);
  const [odometerFocused, setOdometerFocused] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [usedMakeModels, setUsedMakeModels] = useState<UsedMakeModel[]>([]);

  // Autocomplete data: values the user already typed are loaded once; a DB
  // failure just falls back to the bundled catalog — never blocks the form.
  useEffect(() => {
    let cancelled = false;
    Promise.resolve()
      .then(() => listUsedMakeModels(getDatabase()))
      .then((rows) => {
        if (!cancelled) setUsedMakeModels(rows);
      })
      .catch((error) => {
        console.error('Make/model suggestions could not be loaded', error);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const catalogKind = values.vehicleType === 'motorcycle' ? 'moto' : 'car';
  const makeSuggestions = useMemo(
    () =>
      mergeSuggestions(
        usedMakeModels.map((u) => u.make),
        catalogMakesFor(catalogKind),
      ),
    [usedMakeModels, catalogKind],
  );
  const modelSuggestions = useMemo(() => {
    const makeKey = normalizeForMatch(values.make);
    if (!makeKey) return [];
    return mergeSuggestions(
      usedMakeModels.filter((u) => normalizeForMatch(u.make) === makeKey).map((u) => u.model),
      catalogModelsFor(catalogKind, values.make),
    );
  }, [usedMakeModels, catalogKind, values.make]);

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
        <View style={styles.sectionTitleRow}>
          <AppIcon name="document" size={32} />
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {t('vehicles.sectionVehicleData')}
          </ThemedText>
        </View>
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
                  <VehicleIcon variant={vehicleType} size={30} />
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
          suggestions={makeSuggestions}
        />
        <FormField
          label={t('vehicles.model')}
          value={values.model}
          onChangeText={(v) => set('model', v)}
          error={errorFor('model')}
          suggestions={modelSuggestions}
        />
        <FormField
          label={t('vehicles.year')}
          value={values.year}
          onChangeText={(v) => set('year', v)}
          keyboardType="number-pad"
          selectTextOnFocus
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
        <View style={styles.sectionTitleRow}>
          <AppIcon name="fuel" size={32} />
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {t('vehicles.sectionFuelDistance')}
          </ThemedText>
        </View>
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
          label={
            values.preferredDistanceUnit === 'mi'
              ? t('vehicles.vehicleMiles')
              : t('vehicles.vehicleKilometres')
          }
          icon={<AppIcon name="odometer" size={28} />}
          value={odometerFocused ? values.odometer : groupOdometerInput(values.odometer, language)}
          onChangeText={(v) => {
            set('odometer', v.replace(/\D/g, ''));
            setOdometerEdited(true);
          }}
          keyboardType="decimal-pad"
          selectTextOnFocus
          error={errorFor('odometer')}
          onFocus={() => setOdometerFocused(true)}
          onBlur={() => setOdometerFocused(false)}
        />
      </View>

      <View style={styles.card}>
        <View style={styles.sectionTitleRow}>
          <AppIcon name="edit" size={30} />
          <ThemedText type="smallBold" style={styles.sectionTitle}>
            {t('vehicles.notes')}
          </ThemedText>
        </View>
        <FormField
          label={t('vehicles.notes')}
          hideLabel
          value={values.notes ?? ''}
          onChangeText={(v) => set('notes', v)}
          multiline
        />
      </View>

      {typeof children === 'function' ? children(values) : children}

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
      {footer}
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
  sectionTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  sectionTitle: {
    color: MotorColors.text,
    fontSize: FontSize.cardTitle,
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
  errorText: {
    color: MotorColors.error,
  },
});
