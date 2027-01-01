import { Pressable, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import { PART_COMPONENT_KEYS } from '@/features/maintenance/part-components';
import { PART_WORKS, type PartWork, type ServiceLocation } from '@/features/maintenance/types';

/**
 * Shared parts editors used by the registration form and the detail
 * screen's inline editing — same component, so both flows can never
 * diverge. Same stacked layout contract as brake-fields/tire-fields.
 */

export interface PartComponentChipsProps {
  /**
   * Selected catalog keys — a chip is active when its key is in the list.
   * Custom parts don't live here; they activate `customActive` instead.
   */
  value: string[];
  /** Whether the "Otra pieza" free-text chip is active. */
  customActive: boolean;
  /** Called with the toggled key — the caller adds/removes it. */
  onToggle: (key: string) => void;
  /** Toggles the "Otra pieza" chip — the caller shows/hides the input. */
  onCustomPress: () => void;
}

/**
 * "Pieza o componente" multi-select quick picks — a parts record can cover
 * several components under one shared work ("Cambio de bujías y cables").
 * Tapping a catalog chip toggles its canonical key so labels survive a
 * language change. The trailing "Otra pieza" chip opens the free-text
 * input the caller renders below.
 */
export function PartComponentChips({
  value,
  customActive,
  onToggle,
  onCustomPress,
}: PartComponentChipsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.chips}>
      {PART_COMPONENT_KEYS.map((key) => {
        const active = value.includes(key);
        return (
          <Pressable
            key={key}
            onPress={() => onToggle(key)}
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
              {t(`maintenance.partComponents.${key}`)}
            </ThemedText>
          </Pressable>
        );
      })}
      <Pressable
        onPress={onCustomPress}
        accessibilityRole="button"
        accessibilityState={{ selected: customActive }}
        style={({ pressed }) => [
          styles.chip,
          customActive && styles.chipSelected,
          pressed && styles.pressed,
        ]}
      >
        <ThemedText
          type="smallBold"
          style={[styles.chipText, customActive && styles.chipTextSelected]}
        >
          {t('maintenance.partComponents.custom')}
        </ThemedText>
      </Pressable>
    </View>
  );
}

export interface PartWorkChipsProps {
  value: PartWork[];
  onChange: (works: PartWork[]) => void;
}

/**
 * "Qué se hizo" multi-select — a parts record can name several works
 * shared by its components ("Cambio y reparación de batería"), like the
 * brakes/tires work chips. Validation requires at least one.
 */
export function PartWorkChips({ value, onChange }: PartWorkChipsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppIcon name="wrench" size={28} color={MotorColors.actionDark} />
        <ThemedText type="default" style={styles.label}>
          {`${t('maintenance.partWorkLabel')}:`}
        </ThemedText>
      </View>
      <View style={styles.chips}>
        {PART_WORKS.map((work) => {
          const active = value.includes(work);
          return (
            <Pressable
              key={work}
              onPress={() => onChange(active ? value.filter((w) => w !== work) : [...value, work])}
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
                {t(`maintenance.partWorks.${work}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export interface ServiceLocationChipsProps {
  value: ServiceLocation;
  onChange: (location: ServiceLocation) => void;
}

/**
 * "Dónde se hizo" single-select over the shared service_location column:
 * Por mi cuenta / En taller. "Sin indicar" stays implicit — a record with
 * no chip selected simply keeps the `unknown` value. Picking "En taller"
 * makes the same record surface under the Taller view — one row, two
 * filters — and the hint line says so.
 */
export function ServiceLocationChips({ value, onChange }: ServiceLocationChipsProps) {
  const { t } = useTranslation();
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppIcon name="workshop" size={28} color={MotorColors.actionDark} />
        <ThemedText type="default" style={styles.label}>
          {`${t('maintenance.serviceLocationLabel')}:`}
        </ThemedText>
      </View>
      <View style={styles.chips}>
        {(['own', 'workshop'] as const).map((location) => {
          const active = value === location;
          return (
            <Pressable
              key={location}
              onPress={() => onChange(location)}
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
                {t(`maintenance.serviceLocations.${location}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
      {value === 'workshop' ? (
        <ThemedText type="small" themeColor="textSecondary" style={styles.hint}>
          {t('maintenance.workshopHint')}
        </ThemedText>
      ) : null}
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
  hint: {
    marginLeft: 28 + Spacing.two,
  },
  pressed: {
    opacity: 0.65,
  },
});
