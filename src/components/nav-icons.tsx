import { StyleSheet, View } from 'react-native';

import { MotorColors } from '@/constants/theme';

export interface NavGlyphProps {
  /** Bounding-box side in dp. */
  size?: number;
  color?: string;
}

/**
 * Linear wrench glyph drawn from Views — the navigation shell ships no icon
 * dependency; the definitive set arrives later from external SVG assets.
 */
export function WrenchIcon({ size = 22, color = MotorColors.textSecondary }: NavGlyphProps) {
  const line = Math.max(1.5, Math.round(size / 16));
  const head = Math.round(size * 0.44);
  const handle = Math.round(line * 1.6);
  return (
    <View style={{ width: size, height: size }}>
      <View
        style={[
          styles.wrenchHead,
          {
            width: head,
            height: head,
            borderRadius: head / 2,
            borderWidth: line,
            borderColor: color,
          },
        ]}
      />
      <View
        style={[
          styles.wrenchHandle,
          {
            width: handle,
            height: Math.round(size * 0.62),
            borderRadius: handle / 2,
            backgroundColor: color,
            left: Math.round(size * 0.16),
            bottom: Math.round(size * 0.08),
          },
        ]}
      />
    </View>
  );
}

/**
 * Dots glyph — horizontal for the "More" tab, vertical for the kebab menu.
 */
export function DotsIcon({
  size = 22,
  color = MotorColors.textSecondary,
  direction = 'horizontal',
}: NavGlyphProps & { direction?: 'horizontal' | 'vertical' }) {
  const dot = Math.max(3.5, Math.round(size * 0.2));
  const gap = Math.round(dot * 0.9);
  const dotStyle = {
    width: dot,
    height: dot,
    borderRadius: dot / 2,
    backgroundColor: color,
  } as const;
  return (
    <View
      style={{
        width: size,
        height: size,
        flexDirection: direction === 'vertical' ? 'column' : 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap,
      }}
    >
      <View style={dotStyle} />
      <View style={dotStyle} />
      <View style={dotStyle} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrenchHead: {
    position: 'absolute',
    top: 0,
    right: 0,
  },
  wrenchHandle: {
    position: 'absolute',
    transform: [{ rotate: '-45deg' }],
  },
});
