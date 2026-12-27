import { View } from 'react-native';

import { MotorColors } from '@/constants/theme';

export interface NavGlyphProps {
  /** Bounding-box side in dp. */
  size?: number;
  color?: string;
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
