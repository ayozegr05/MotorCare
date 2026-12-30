/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://unistyl.es/), etc.
 */

import { Platform } from 'react-native';

export const Colors = {
  light: {
    text: '#000000',
    background: '#ffffff',
    backgroundElement: '#F0F0F3',
    backgroundSelected: '#E0E1E6',
    textSecondary: '#60646C',
  },
  dark: {
    text: '#ffffff',
    background: '#000000',
    backgroundElement: '#212225',
    backgroundSelected: '#2E3135',
    textSecondary: '#B0B4BA',
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: 'var(--font-display)',
    serif: 'var(--font-serif)',
    rounded: 'var(--font-rounded)',
    mono: 'var(--font-mono)',
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
} as const;

export const MaxContentWidth = 800;

/**
 * MotorCare visual tokens — the approved Phase 1.5 palette and geometry
 * (docs/DESIGN.md). `Colors` above still serves the current screens; the
 * restyle PRs migrate screens/components onto these tokens.
 */
export const MotorColors = {
  /** App background — light blue-grey. */
  background: '#EEF3F5',
  /** Cards and elevated surfaces. */
  surface: '#FFFFFF',
  /** Petroleum blue — detail/form headers. */
  petroleum: '#123B4A',
  /** Teal — primary actions, active tab/selection. */
  action: '#0B8F87',
  /** Darker teal — field icons on light/mint surfaces. */
  actionDark: '#086B65',
  /** Amber — upcoming maintenance only. */
  warning: '#E5A33D',
  /** Red — overdue, urgent or destructive only. */
  error: '#C94C4C',
  /** Muted red tint — destructive-action surface. */
  errorSurface: '#FDECEA',
  text: '#17212B',
  textSecondary: '#66727D',
  border: '#DDE3E7',
  /** Mid grey — hairline separators that must stay subtle but visible. */
  divider: '#A1AAB2',
  /** Icons and text placed on the petroleum header. */
  onPetroleum: '#FFFFFF',
} as const;

export const Radii = {
  small: 8,
  medium: 12,
  card: 16,
} as const;

/** Very soft elevation for cards — see docs/DESIGN.md. */
export const Shadows = {
  card: {
    shadowColor: MotorColors.text,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
} as const;

/** Minimum interactive target size (pt/dp). */
export const MinTouchTarget = 44;

/** Shared type scale used by `ThemedText` styles. */
export const FontSize = {
  code: 12,
  small: 14,
  body: 16,
  /** Card section titles ("Datos del vehículo", "Mantenimiento de aceite", …). */
  cardTitle: 17,
  subtitle: 32,
  title: 48,
} as const;
