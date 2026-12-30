import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { FormField } from '@/components/form-field';
import { groupOdometerInput } from '@/features/vehicles/units';
import { ThemedText } from '@/components/themed-text';
import { FontSize, MinTouchTarget, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';
import type {
  OilIntervalField,
  OilIntervalFormValues,
  OilTimeUnit,
} from '@/features/maintenance/oil-intervals';
import { OIL_VISCOSITIES } from '@/features/maintenance/oil-viscosities';
import type { DistanceUnit } from '@/features/vehicles/types';
import type { AppLanguage } from '@/i18n';

/** Common interval presets per vehicle distance unit — tapping fills the field. */
const KM_CHIPS: Record<DistanceUnit, number[]> = {
  km: [5000, 7500, 10000, 15000, 20000, 30000],
  mi: [3000, 5000, 6000, 10000, 12000, 20000],
};
const MONTH_CHIPS = [1, 3, 6, 12, 24];
const TIME_UNITS: readonly OilTimeUnit[] = ['months', 'days'];

export interface OilIntervalsSectionProps {
  values: OilIntervalFormValues;
  onChange: (field: OilIntervalField, value: string) => void;
  /** Switches a time interval between months and days (value conversion included). */
  onUnitChange: (which: 'oilChange' | 'levelCheck', unit: OilTimeUnit) => void;
  errors: Partial<Record<OilIntervalField, string>>;
  /** Distance unit label for the km-based field captions. */
  distanceUnitLabel: string;
  /** Vehicle's preferred unit — selects the km chip presets. */
  distanceUnit: DistanceUnit;
  /** Oil types from the user's own history — quick-pick chips; empty = no chips. */
  oilTypeChips: string[];
  loading: boolean;
  error: boolean;
  onRetry: () => void;
}

interface IntervalChipsProps {
  values: readonly (number | string)[];
  format: (value: number | string) => string;
  currentText: string;
  onPick: (value: number | string) => void;
}

/** Quick-pick chips for common values — the field stays free text. */
function IntervalChips({ values, format, currentText, onPick }: IntervalChipsProps) {
  return (
    <View style={styles.chips}>
      {values.map((value) => {
        const active = currentText.trim().toLowerCase() === String(value).toLowerCase();
        return (
          <Pressable
            key={value}
            onPress={() => onPick(value)}
            accessibilityRole="button"
            accessibilityState={{ selected: active }}
            style={({ pressed }) => [
              styles.chip,
              active && styles.chipSelected,
              pressed && styles.pressed,
            ]}
          >
            <ThemedText type="small" style={[styles.chipText, active && styles.chipTextSelected]}>
              {format(value)}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

interface TimeIntervalFieldProps {
  label: string;
  text: string;
  unit: OilTimeUnit;
  onTextChange: (value: string) => void;
  onUnitChange: (unit: OilTimeUnit) => void;
  error: string | null;
  unitLabel: (unit: number | string) => string;
}

/**
 * One time-based interval: free input + a months/days switch right-aligned.
 * Month presets show as chips only in months mode — days have no meaningful
 * "common" values beyond what the user already knows.
 */
function TimeIntervalField({
  label,
  text,
  unit,
  onTextChange,
  onUnitChange,
  error,
  unitLabel,
}: TimeIntervalFieldProps) {
  return (
    <View style={styles.fieldBlock}>
      <FormField
        label={label}
        labelAccessory={
          <IntervalChips
            values={TIME_UNITS}
            format={unitLabel}
            currentText={unit}
            onPick={(v) => onUnitChange(v as OilTimeUnit)}
          />
        }
        value={text}
        onChangeText={onTextChange}
        keyboardType="number-pad"
        selectTextOnFocus
        error={error}
      />
      {unit === 'months' ? (
        <IntervalChips
          values={MONTH_CHIPS}
          format={String}
          currentText={text}
          onPick={(v) => onTextChange(String(v))}
        />
      ) : null}
    </View>
  );
}

/**
 * Optional oil-interval configuration — a section of the Edit vehicle screen
 * (docs/DESIGN.md §5). Time intervals are asked in months (stored internally
 * as days); a km-based level check is not offered — it needs a live odometer.
 * Hidden while the persisted config is loading/failed so a failed load is
 * never presented as an empty form.
 */
export function OilIntervalsSection({
  values,
  onChange,
  onUnitChange,
  errors,
  distanceUnitLabel,
  distanceUnit,
  oilTypeChips,
  loading,
  error,
  onRetry,
}: OilIntervalsSectionProps) {
  const { t, i18n } = useTranslation();
  const language = (i18n.resolvedLanguage ?? i18n.language) as AppLanguage;
  const [kmFocused, setKmFocused] = useState(false);
  const formatKm = (v: number | string) => {
    try {
      return new Intl.NumberFormat(i18n.language).format(Number(v));
    } catch {
      return String(v);
    }
  };
  const unitLabel = (unit: number | string) =>
    unit === 'days' ? t('units.days') : t('units.months');

  return (
    <View style={styles.card}>
      <View style={styles.titleRow}>
        <AppIcon name="oil" size={44} />
        <ThemedText type="smallBold" style={styles.heading}>
          {t('maintenance.intervalsSectionTitle')}
        </ThemedText>
      </View>
      {loading ? (
        <View style={styles.loading}>
          <ActivityIndicator color={MotorColors.action} size="small" />
          <ThemedText type="small" themeColor="textSecondary">
            {t('states.loading')}
          </ThemedText>
        </View>
      ) : error ? (
        <View style={styles.loading}>
          <ThemedText type="small" style={styles.errorText}>
            {t('maintenance.intervalsLoadError')}
          </ThemedText>
          <Pressable
            onPress={onRetry}
            accessibilityRole="button"
            style={({ pressed }) => [styles.retryButton, pressed && styles.pressed]}
          >
            <ThemedText type="smallBold" style={styles.retryText}>
              {t('common.retry')}
            </ThemedText>
          </Pressable>
        </View>
      ) : (
        <>
          <View style={styles.fieldBlock}>
            <FormField
              label={t('maintenance.oilType')}
              value={values.oilType}
              onChangeText={(v) => onChange('oilType', v)}
              error={errors.oilType ?? null}
              suggestions={[...OIL_VISCOSITIES]}
            />
            {oilTypeChips.length > 0 ? (
              <IntervalChips
                values={oilTypeChips}
                format={String}
                currentText={values.oilType}
                onPick={(v) => onChange('oilType', String(v))}
              />
            ) : null}
          </View>
          <View style={styles.fieldBlock}>
            <FormField
              label={t('maintenance.intervalOilChangeKm', { unit: distanceUnitLabel })}
              value={
                kmFocused ? values.oilChangeKm : groupOdometerInput(values.oilChangeKm, language)
              }
              onChangeText={(v) => onChange('oilChangeKm', v.replace(/\D/g, ''))}
              keyboardType="decimal-pad"
              selectTextOnFocus
              error={errors.oilChangeKm ?? null}
              onFocus={() => setKmFocused(true)}
              onBlur={() => setKmFocused(false)}
            />
            <IntervalChips
              values={KM_CHIPS[distanceUnit]}
              format={formatKm}
              currentText={values.oilChangeKm}
              onPick={(v) => onChange('oilChangeKm', String(v))}
            />
          </View>
          <TimeIntervalField
            label={t('maintenance.intervalOilChangeTime')}
            text={values.oilChangeTime}
            unit={values.oilChangeUnit}
            onTextChange={(v) => onChange('oilChangeTime', v)}
            onUnitChange={(u) => onUnitChange('oilChange', u)}
            error={errors.oilChangeTime ?? null}
            unitLabel={unitLabel}
          />
          <TimeIntervalField
            label={t('maintenance.intervalLevelCheckTime')}
            text={values.levelCheckTime}
            unit={values.levelCheckUnit}
            onTextChange={(v) => onChange('levelCheckTime', v)}
            onUnitChange={(u) => onUnitChange('levelCheck', u)}
            error={errors.levelCheckTime ?? null}
            unitLabel={unitLabel}
          />
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.three,
    ...Shadows.card,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  heading: {
    color: MotorColors.text,
    fontSize: FontSize.cardTitle,
  },
  fieldBlock: {
    gap: Spacing.two,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  chipSelected: {
    borderColor: MotorColors.action,
    backgroundColor: `${MotorColors.action}1F`,
  },
  chipText: {
    color: MotorColors.text,
  },
  chipTextSelected: {
    color: MotorColors.action,
  },
  loading: {
    gap: Spacing.two,
  },
  retryButton: {
    backgroundColor: MotorColors.action,
    borderRadius: Radii.medium,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: Spacing.four,
    minHeight: MinTouchTarget,
  },
  retryText: {
    color: MotorColors.surface,
  },
  pressed: {
    opacity: 0.65,
  },
  errorText: {
    color: MotorColors.error,
    textAlign: 'center',
  },
});
