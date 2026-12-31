import { useRef } from 'react';
import {
  Image,
  Pressable,
  StyleSheet,
  TextInput,
  View,
  type TextInputInstance,
} from 'react-native';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { MinTouchTarget, MotorColors, Radii, Spacing } from '@/constants/theme';
import {
  TIRE_POSITIONS,
  TIRE_WORKS,
  tirePositionGroupKey,
  type TirePosition,
  type TireWork,
} from '@/features/maintenance/types';

/**
 * Shared tire editors used by the registration form and the detail
 * screen's inline editing — same component, so both flows can never
 * diverge. Mirrors {@link BrakeWorkChips}/{@link BrakeAxleChips}.
 */

/** Top-down car art whose wheels are drawn uncoloured (owner-provided). */
const CAR_BASE = require('../../../assets/images/icons/primary/tires-car-base.png');
/** Coloured wheel sprites cropped pixel-exact from the same art — placing
 *  one over its uncoloured twin recreates the original illustration. */
const TIRE_SPRITES: Record<TirePosition, number> = {
  frontLeft: require('../../../assets/images/icons/primary/tire-fl.png'),
  frontRight: require('../../../assets/images/icons/primary/tire-fr.png'),
  rearLeft: require('../../../assets/images/icons/primary/tire-rl.png'),
  rearRight: require('../../../assets/images/icons/primary/tire-rr.png'),
};

/**
 * Each wheel sprite's rect as a fraction of the car art (221x384 px
 * canvas): exactly where it was cropped from, so selected wheels land
 * pixel-perfect over the uncoloured base — no seams, no veils.
 */
const SLOT_LAYOUT: Record<
  TirePosition,
  { left: string; top: string; width: string; height: string }
> = {
  frontLeft: { left: '4.5%', top: '12.2%', width: '17.2%', height: '19.5%' },
  frontRight: { left: '75.1%', top: '12.2%', width: '20.4%', height: '19.8%' },
  rearLeft: { left: '4.5%', top: '66.4%', width: '17.2%', height: '22.4%' },
  rearRight: { left: '78.3%', top: '69%', width: '17.2%', height: '19.8%' },
};

export interface TireWorkChipsProps {
  value: TireWork[];
  onChange: (work: TireWork[]) => void;
}

/**
 * "Qué se hizo" multi-select — checkbox chips in canonical TIRE_WORKS
 * order (Cambio · Reparación · Rotación / Alineación · Equilibrado wraps
 * to two rows on mobile), per the approved mockup. The stored list is
 * re-sorted canonically on every change.
 */
export function TireWorkChips({ value, onChange }: TireWorkChipsProps) {
  const { t } = useTranslation();
  const toggle = (work: TireWork) => {
    const next = value.includes(work) ? value.filter((w) => w !== work) : [...value, work];
    onChange(TIRE_WORKS.filter((w) => next.includes(w)));
  };
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppIcon name="wrench" size={28} color={MotorColors.actionDark} />
        <ThemedText type="default" style={styles.label}>
          {`${t('maintenance.tireWorkLabel')}:`}
        </ThemedText>
      </View>
      <View style={styles.chips}>
        {TIRE_WORKS.map((work) => {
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
              <View style={[styles.checkbox, active && styles.checkboxSelected]}>
                {active ? <ThemedText style={styles.checkboxMark}>✓</ThemedText> : null}
              </View>
              <ThemedText
                type="smallBold"
                style={[styles.chipText, active && styles.chipTextSelected]}
              >
                {t(`maintenance.tireWorks.${work}`)}
              </ThemedText>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/**
 * Human summary of a wheel-position set — the common groups get their own
 * label ("Los cuatro", "Delanteros", "Traseros", "Delanteros y traseros")
 * and partial mixes join the individual position names.
 */
export function tirePositionsLabel(positions: TirePosition[], t: (key: string) => string): string {
  const groupKey = tirePositionGroupKey(positions);
  if (groupKey) return t(groupKey);
  return positions.map((position) => t(`maintenance.tirePositions.${position}`)).join(' · ');
}

/**
 * Splits a stored size ("195/55 R15", or partial while typing) into its
 * three segments; extra digit groups beyond the third are ignored.
 */
function splitTireSize(value: string): [string, string, string] {
  const groups = value.match(/\d+/g) ?? [];
  return [groups[0] ?? '', groups[1] ?? '', groups[2] ?? ''];
}

/** Composes the canonical "W/A Rd" size; missing tail parts are skipped. */
function joinTireSize(width: string, aspect: string, rim: string): string {
  let size = width;
  if (aspect) size += `/${aspect}`;
  if (rim) size += `${size ? ' ' : ''}R${rim}`;
  return size;
}

/**
 * Display-only normalization for stored sizes — pre-segmented records saved
 * "195/55/15" without the "R"; recompose digit groups into "195/55 R15" so
 * old and new records render identically. Non-numeric values pass through.
 */
export function displayTireSize(value: string): string {
  const [width, aspect, rim] = splitTireSize(value);
  return width ? joinTireSize(width, aspect, rim) : value;
}

/** Display-only: capitalises each word of a stored free-text brand
 *  ("michelin pilot" → "Michelin Pilot"); letters already uppercase stay. */
export function displayTireBrand(value: string): string {
  return value.replace(/(^|\s)(\p{L})/gu, (_m, sep: string, ch: string) => sep + ch.toUpperCase());
}

export interface TireSizeInputProps {
  /** Canonical "195/55 R15" string (or any partial form while typing). */
  value: string;
  onChange: (size: string) => void;
  accessibilityLabel: string;
}

/**
 * Segmented tire-size input inside a single mint box: width │ aspect │
 * R rim, with automatic focus advance (3 → 2 → 2 digits) — the separators
 * and the "R" are fixed, only digits are editable. Used by the form and
 * the detail's inline editing, like the other shared tire fields.
 */
export function TireSizeInput({ value, onChange, accessibilityLabel }: TireSizeInputProps) {
  const aspectRef = useRef<TextInputInstance>(null);
  const rimRef = useRef<TextInputInstance>(null);
  const [width, aspect, rim] = splitTireSize(value);
  const commit = (w: string, a: string, r: string) => onChange(joinTireSize(w, a, r));
  const digits = (v: string, max: number) => v.replace(/\D/g, '').slice(0, max);
  return (
    <View style={styles.sizeBox}>
      <TextInput
        value={width}
        onChangeText={(v) => {
          const next = digits(v, 3);
          commit(next, aspect, rim);
          if (next.length === 3) aspectRef.current?.focus();
        }}
        keyboardType="number-pad"
        placeholder="195"
        placeholderTextColor={MotorColors.textSecondary}
        accessibilityLabel={accessibilityLabel}
        style={styles.sizeSegment}
      />
      <View style={styles.sizeDivider} />
      <TextInput
        ref={aspectRef}
        value={aspect}
        onChangeText={(v) => {
          const next = digits(v, 2);
          commit(width, next, rim);
          if (next.length === 2) rimRef.current?.focus();
        }}
        keyboardType="number-pad"
        placeholder="55"
        placeholderTextColor={MotorColors.textSecondary}
        accessibilityLabel={accessibilityLabel}
        style={styles.sizeSegment}
      />
      <View style={styles.sizeDivider} />
      <ThemedText type="default" style={styles.sizePrefix}>
        R
      </ThemedText>
      <TextInput
        ref={rimRef}
        value={rim}
        onChangeText={(v) => commit(width, aspect, digits(v, 2))}
        keyboardType="number-pad"
        placeholder="15"
        placeholderTextColor={MotorColors.textSecondary}
        accessibilityLabel={accessibilityLabel}
        style={styles.sizeSegment}
      />
    </View>
  );
}

export interface TirePositionSelectorProps {
  value: TirePosition[];
  onChange: (positions: TirePosition[]) => void;
}

/**
 * "Ubicación de los neumáticos" — the top-down car diagram where each
 * wheel is a tap target. Wheels are drawn uncoloured in the base art;
 * selecting one shows its coloured sprite cropped from the same art, so
 * the result is pixel-identical to the original illustration. The derived
 * summary pill appears under the car once at least one wheel is selected.
 */
export function TirePositionSelector({ value, onChange }: TirePositionSelectorProps) {
  const { t } = useTranslation();
  const toggle = (position: TirePosition) => {
    const next = value.includes(position)
      ? value.filter((p) => p !== position)
      : [...value, position];
    onChange(TIRE_POSITIONS.filter((p) => next.includes(p)));
  };
  return (
    <View style={styles.field}>
      <View style={styles.labelRow}>
        <AppIcon name="carTop" size={28} color={MotorColors.actionDark} />
        <ThemedText type="default" style={styles.label}>
          {`${t('maintenance.tirePositionsLabel')}:`}
        </ThemedText>
      </View>
      <ThemedText type="small" themeColor="textSecondary">
        {t('maintenance.tirePositionsHint')}
      </ThemedText>
      <View style={styles.carWrap}>
        <Image source={CAR_BASE} style={styles.carImage} resizeMode="contain" />
        {TIRE_POSITIONS.map((position) => {
          const active = value.includes(position);
          const layout = SLOT_LAYOUT[position];
          return (
            <Pressable
              key={position}
              onPress={() => toggle(position)}
              accessibilityRole="button"
              accessibilityState={{ selected: active }}
              accessibilityLabel={t(`maintenance.tirePositions.${position}`)}
              // The visual slots are smaller than a touch target — the
              // slop keeps each wheel comfortably tappable.
              hitSlop={12}
              style={[
                styles.slot,
                {
                  left: layout.left as never,
                  top: layout.top as never,
                  width: layout.width as never,
                  height: layout.height as never,
                },
              ]}
            >
              {active ? (
                <Image
                  source={TIRE_SPRITES[position]}
                  style={styles.slotImage}
                  resizeMode="stretch"
                />
              ) : null}
            </Pressable>
          );
        })}
      </View>
      {value.length > 0 ? (
        <View style={styles.summaryPill}>
          <ThemedText type="smallBold" style={styles.summaryText}>
            {tirePositionsLabel(value, t)}
          </ThemedText>
        </View>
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
    gap: Spacing.one,
    borderRadius: Radii.medium,
    borderWidth: 1,
    borderColor: MotorColors.border,
    backgroundColor: MotorColors.surface,
    paddingHorizontal: Spacing.three,
    minHeight: MinTouchTarget,
  },
  chipSelected: {
    borderColor: MotorColors.action,
    backgroundColor: MotorColors.action,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: Radii.small,
    borderWidth: 1.5,
    borderColor: MotorColors.textSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxSelected: {
    borderColor: MotorColors.surface,
    backgroundColor: 'transparent',
  },
  checkboxMark: {
    color: MotorColors.surface,
    fontSize: 12,
    lineHeight: 14,
    fontWeight: 700,
  },
  chipText: {
    color: MotorColors.text,
  },
  chipTextSelected: {
    color: MotorColors.surface,
  },
  carWrap: {
    alignSelf: 'center',
    width: 110,
    aspectRatio: 221 / 384,
  },
  carImage: {
    position: 'absolute',
    top: 0,
    left: 0,
    width: '100%',
    height: '100%',
  },
  slot: {
    position: 'absolute',
    alignItems: 'center',
    justifyContent: 'center',
  },
  slotImage: {
    width: '100%',
    height: '100%',
  },
  sizeBox: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.one,
    paddingVertical: Spacing.one,
    paddingHorizontal: Spacing.two,
    borderWidth: 1,
    borderColor: MotorColors.border,
    borderRadius: Radii.small,
    backgroundColor: `${MotorColors.action}14`,
  },
  sizeSegment: {
    flex: 1,
    color: MotorColors.text,
    fontSize: 16,
    fontWeight: 700,
    textAlign: 'center',
    paddingVertical: 0,
  },
  sizeDivider: {
    width: 2,
    alignSelf: 'stretch',
    marginVertical: 4,
    marginHorizontal: Spacing.one,
    backgroundColor: MotorColors.divider,
    borderRadius: 1,
  },
  sizePrefix: {
    color: MotorColors.textSecondary,
    fontWeight: 700,
  },
  summaryPill: {
    alignSelf: 'center',
    backgroundColor: `${MotorColors.action}1F`,
    borderRadius: 999,
    paddingHorizontal: Spacing.three,
    paddingVertical: Spacing.one,
  },
  summaryText: {
    color: MotorColors.action,
  },
  pressed: {
    opacity: 0.65,
  },
});
