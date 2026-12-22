import { View } from 'react-native';

import { MotorColors } from '@/constants/theme';

export interface VehicleIconProps {
  variant: 'car' | 'motorcycle';
  /** Bounding-box side in dp. */
  size?: number;
  color?: string;
}

/**
 * Linear vehicle glyph drawn from bordered Views — the design calls for
 * linear automotive iconography and we ship no icon dependency yet.
 */
export function VehicleIcon({
  variant,
  size = 40,
  color = MotorColors.petroleum,
}: VehicleIconProps) {
  const line = Math.max(1.5, Math.round(size / 24));
  const wheel = Math.round(size * 0.26);
  const wheelStyle = {
    width: wheel,
    height: wheel,
    borderRadius: wheel / 2,
    borderWidth: line,
    borderColor: color,
    backgroundColor: 'transparent',
  } as const;
  const body = { borderWidth: line, borderColor: color, backgroundColor: 'transparent' } as const;

  if (variant === 'motorcycle') {
    const bar = size * 0.52;
    return (
      <View style={{ width: size, height: Math.round(size * 0.66) }}>
        <View
          style={[
            body,
            {
              position: 'absolute',
              left: size * 0.18,
              top: size * 0.18,
              width: bar,
              height: line * 2,
              borderRadius: line,
              transform: [{ rotate: '-14deg' }],
            },
          ]}
        />
        <View
          style={[
            body,
            {
              position: 'absolute',
              left: size * 0.62,
              top: size * 0.02,
              width: line * 2,
              height: size * 0.3,
              borderRadius: line,
              transform: [{ rotate: '24deg' }],
            },
          ]}
        />
        <View style={[wheelStyle, { position: 'absolute', left: 0, bottom: 0 }]} />
        <View style={[wheelStyle, { position: 'absolute', right: 0, bottom: 0 }]} />
      </View>
    );
  }

  return (
    <View style={{ width: size, height: Math.round(size * 0.66) }}>
      <View
        style={[
          body,
          {
            position: 'absolute',
            left: size * 0.2,
            top: 0,
            width: size * 0.48,
            height: size * 0.32,
            borderRadius: size * 0.1,
          },
        ]}
      />
      <View
        style={[
          body,
          {
            position: 'absolute',
            left: 0,
            right: 0,
            bottom: wheel * 0.35,
            height: size * 0.3,
            borderRadius: size * 0.12,
          },
        ]}
      />
      <View style={[wheelStyle, { position: 'absolute', left: size * 0.12, bottom: 0 }]} />
      <View style={[wheelStyle, { position: 'absolute', right: size * 0.12, bottom: 0 }]} />
    </View>
  );
}
