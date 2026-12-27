import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { router } from 'expo-router';
import { useTranslation } from 'react-i18next';

import { AppIcon } from '@/components/app-icon';
import { ThemedText } from '@/components/themed-text';
import { BellIcon } from '@/components/secondary-icons';
import { VehicleIcon } from '@/components/vehicle-icon';
import { MinTouchTarget, MotorColors, Spacing } from '@/constants/theme';

export type NavSection = 'vehicles' | 'maintenance' | 'reminders';

interface NavItem {
  key: NavSection;
  labelKey: string;
  onPress: () => void;
  icon: (color: string) => ReactNode;
}

const ITEMS: NavItem[] = [
  {
    key: 'vehicles',
    labelKey: 'nav.vehicles',
    onPress: () => router.replace('/'),
    icon: (color) => <VehicleIcon variant="car" size={24} color={color} />,
  },
  {
    key: 'maintenance',
    labelKey: 'nav.maintenance',
    onPress: () => router.replace('/maintenance'),
    icon: (color) => <AppIcon name="wrench" size={24} color={color} />,
  },
  {
    key: 'reminders',
    labelKey: 'nav.reminders',
    onPress: () => router.replace('/reminders'),
    icon: (color) => <BellIcon size={24} color={color} />,
  },
];

/**
 * Bottom navigation bar for the main garage screen — docs/DESIGN.md.
 * White surface with a subtle top border; the active section uses teal and
 * every item keeps the 44 dp minimum touch target.
 */
export function BottomNavBar({ active }: { active: NavSection }) {
  const { t } = useTranslation();

  return (
    <View style={styles.bar}>
      {ITEMS.map((item) => {
        const selected = item.key === active;
        const color = selected ? MotorColors.action : MotorColors.textSecondary;
        return (
          <Pressable
            key={item.key}
            onPress={item.onPress}
            accessibilityRole="button"
            accessibilityLabel={t(item.labelKey)}
            accessibilityState={{ selected }}
            style={({ pressed }) => [styles.item, pressed && styles.pressed]}
          >
            {item.icon(color)}
            <ThemedText
              type={selected ? 'smallBold' : 'small'}
              style={[styles.label, { color }]}
              numberOfLines={1}
            >
              {t(item.labelKey)}
            </ThemedText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    backgroundColor: MotorColors.surface,
    borderTopWidth: 1,
    borderTopColor: MotorColors.border,
  },
  item: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.half,
    paddingVertical: Spacing.two,
    minHeight: MinTouchTarget,
  },
  pressed: {
    opacity: 0.65,
  },
  label: {
    fontSize: 12,
    lineHeight: 16,
  },
});
