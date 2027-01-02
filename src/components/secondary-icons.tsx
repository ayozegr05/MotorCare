import { View } from 'react-native';

import { MotorColors } from '@/constants/theme';

/**
 * Provisional secondary icons — minimal linear glyphs drawn from Views so the
 * shell ships no icon-library dependency. They are isolated behind these
 * components on purpose: the definitive set will replace them here without
 * touching any screen. Keep them simple, consistent and single-colour.
 */

export interface SecondaryGlyphProps {
  /** Bounding-box side in dp. */
  size?: number;
  color?: string;
}

/** Plus — FABs and add actions. */
export function PlusIcon({ size = 24, color = MotorColors.surface }: SecondaryGlyphProps) {
  const line = Math.max(2, Math.round(size / 9));
  const bar = Math.round(size * 0.58);
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          position: 'absolute',
          width: bar,
          height: line,
          borderRadius: line / 2,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          width: line,
          height: bar,
          borderRadius: line / 2,
          backgroundColor: color,
        }}
      />
    </View>
  );
}

/** Close (X) — dismiss sheets and modals. */
export function CloseIcon({ size = 22, color = MotorColors.textSecondary }: SecondaryGlyphProps) {
  const line = Math.max(2, Math.round(size / 10));
  const bar = Math.round(size * 0.62);
  const barStyle = {
    position: 'absolute' as const,
    width: bar,
    height: line,
    borderRadius: line / 2,
    backgroundColor: color,
  };
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View style={[barStyle, { transform: [{ rotate: '45deg' }] }]} />
      <View style={[barStyle, { transform: [{ rotate: '-45deg' }] }]} />
    </View>
  );
}

/** Archive box — secondary vehicle action. */
export function ArchiveIcon({ size = 20, color = MotorColors.textSecondary }: SecondaryGlyphProps) {
  const line = Math.max(1.5, Math.round(size / 11));
  return (
    <View style={{ width: size, height: size, alignItems: 'center' }}>
      <View
        style={{
          width: size,
          height: Math.round(size * 0.24),
          borderRadius: Math.round(size * 0.08),
          borderWidth: line,
          borderColor: color,
        }}
      />
      <View
        style={{
          width: Math.round(size * 0.82),
          height: Math.round(size * 0.56),
          marginTop: Math.round(size * 0.08),
          borderWidth: line,
          borderColor: color,
          borderTopLeftRadius: Math.round(size * 0.06),
          borderTopRightRadius: Math.round(size * 0.06),
          borderBottomLeftRadius: Math.round(size * 0.14),
          borderBottomRightRadius: Math.round(size * 0.14),
        }}
      >
        <View
          style={{
            alignSelf: 'center',
            width: Math.round(size * 0.32),
            height: line,
            borderRadius: line / 2,
            backgroundColor: color,
            marginTop: Math.round(size * 0.18),
          }}
        />
      </View>
    </View>
  );
}

/** Chevron — forwards affordance in tappable rows. */
export function ChevronIcon({ size = 20, color = MotorColors.textSecondary }: SecondaryGlyphProps) {
  const side = Math.round(size * 0.42);
  const line = Math.max(1.5, Math.round(size / 10));
  return (
    <View style={{ width: size, height: size, alignItems: 'center', justifyContent: 'center' }}>
      <View
        style={{
          width: side,
          height: side,
          borderRightWidth: line,
          borderTopWidth: line,
          borderColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
}
