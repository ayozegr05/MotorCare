import { Image } from 'react-native';

const SOURCES = {
  car: {
    petroleum: require('../../assets/images/vehicles/vehicle-car-petroleum.png'),
    white: require('../../assets/images/vehicles/vehicle-car-white.png'),
  },
  motorcycle: {
    petroleum: require('../../assets/images/vehicles/vehicle-motorcycle-petroleum.png'),
    white: require('../../assets/images/vehicles/vehicle-motorcycle-white.png'),
  },
} as const;

export interface VehicleIconProps {
  variant: 'car' | 'motorcycle';
  /** Rendered side in dp — the asset keeps its own proportions via `contain`. */
  size?: number;
  /**
   * Asset tone: `petroleum` art on light surfaces (cards, forms, empty state)
   * and `white` art on the petroleum detail header.
   */
  tone?: 'petroleum' | 'white';
  /**
   * Optional dynamic tint (e.g. the bottom-nav active/inactive color). When
   * omitted the PNG renders with its approved colors untouched.
   */
  color?: string;
}

/**
 * Definitive vehicle artwork — linear car/motorcycle PNGs rendered from the
 * approved external assets. Decorative: the adjacent text already identifies
 * the vehicle, so the image is hidden from assistive technologies.
 */
export function VehicleIcon({ variant, size = 40, tone = 'petroleum', color }: VehicleIconProps) {
  return (
    <Image
      source={SOURCES[variant][tone]}
      style={[{ width: size, height: size }, color ? { tintColor: color } : null]}
      resizeMode="contain"
      accessibilityElementsHidden
      importantForAccessibility="no"
    />
  );
}
