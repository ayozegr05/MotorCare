import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon, type AppIconName } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { BRAKE_WORKS, type BrakeAxle, type BrakeWork } from '@/features/maintenance/types';

/**
 * Shared brake editors used by the registration form and the detail
 * screen's inline editing — same component, so both flows can never
 * diverge. The stacked layout (icon + bold label, chips below) is the
 * multi-value counterpart of the single-line MintFieldRow.
 */

export interface BrakeWorkChipsProps {
  value: BrakeWork[];
  onChange: (work: BrakeWork[]) => void;
}

/**
 * "Qué se hizo" multi-select — toggle chips in canonical BRAKE_WORKS order
 * (Pastillas · Discos · Líquido / Zapatas · Otro wraps to two rows on
 * mobile). The stored list is re-sorted canonically on every change.
 */
export function BrakeWorkChips({ value, onChange }: BrakeWorkChipsProps) {
  const { t } = useTranslation();
  const toggle = (work: BrakeWork) => {
    const next = value.includes(work) ? value.filter((w) => w !== work) : [...value, work];
    onChange(BRAKE_WORKS.filter((w) => next.includes(w)));
  };
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppIcon name="brakes" size={28} color={MotorColors.actionDark} />
        <ThemedText type="default" style={styles.label}>
          {`${t('maintenance.brakeWorkLabel')}:`}
        </ThemedText>
      </View>
      <View style={styles.chips}>
        {BRAKE_WORKS.map((work) => {
          const active = value.includes(work);
          return (
            <Pressable
              key={work}
              onPress={() => toggle(work)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipSelected,
                pressed && styles.pressed,
              ]}
            >
              <ThemedText
                type="smallBold"
                style={[styles.chipText, active && styles.chipTextSelected]}
              >
                {t(`maintenance.brakeWorks.${work}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface BrakeAxleChipsProps {
  value: BrakeAxle | null;
  onChange: (axle: BrakeAxle | null) => void;
}

/**
 * "Eje" single-select — Delantero / Trasero / Ambos plus the explicit
 * "No indicado" (null), so an unanswered record is a real choice rather
 * than an implicit default.
 */
/**
 * The label icon mirrors the selection — the front (top) axle fills when
 * Delantero is picked, the rear (bottom) one for Trasero, both for Ambos;
 * "No indicado" keeps the plain outline.
 */
export function axleIconFor(value: BrakeAxle | null): AppIconName {
  return value === 'front'
    ? 'axleFront'
    : value === 'rear'
      ? 'axleRear'
      : value === 'both'
        ? 'axleBoth'
        : 'axle';
}

export function BrakeAxleChips({ value, onChange }: BrakeAxleChipsProps) {
  const { t } = useTranslation();
  const options: { value: BrakeAxle | null; key: string }[] = [
    { value: 'front', key: 'front' },
    { value: 'rear', key: 'rear' },
    { value: 'both', key: 'both' },
    { value: null, key: 'unspecified' },
  ];
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppIcon name={axleIconFor(value)} size={28} color={MotorColors.actionDark} />
        <ThemedText type="default" style={styles.label}>
          {`${t('maintenance.brakeAxleLabel')}:`}
        </ThemedText>
      </View>
      <View style={styles.chips}>
        {options.map((option) => {
          const active = option.value === value;
          return (
            <Pressable
              key={option.key}
              onPress={() => onChange(option.value)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              style={({ pressed }) => [
                styles.chip,
                active && styles.chipSelected,
                pressed && styles.pressed,
              ]}
            >
              <ThemedText
                type="smallBold"
                style={[styles.chipText, active && styles.chipTextSelected]}
              >
                {t(`maintenance.brakeAxles.${option.key}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  field: {
    gap: Spacing.two,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  label: {
    color: MotorColors.text,
    fontWeight: 700,
  },
  chips: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: Spacing.two,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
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
  pressed: {
    opacity: 0.65,
  },
});
