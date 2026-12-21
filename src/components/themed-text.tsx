import { Platform, StyleSheet, Text, type TextProps } from 'react-native';

import { FontSize, Fonts, MotorColors, ThemeColor } from '@/constants/theme';
import { useTheme } from '@/hooks/use-theme';

export type ThemedTextProps = TextProps & {
  type?: 'default' | 'title' | 'small' | 'smallBold' | 'subtitle' | 'link' | 'linkPrimary' | 'code';
  themeColor?: ThemeColor;
};

export function ThemedText({ style, type = 'default', themeColor, ...rest }: ThemedTextProps) {
  const theme = useTheme();

  return <Text style={[{ color: theme[themeColor ?? 'text'] }, styles[type], style]} {...rest} />;
}

const styles = StyleSheet.create({
  small: {
    fontSize: FontSize.small,
    lineHeight: 20,
    fontWeight: 500,
  },
  smallBold: {
    fontSize: FontSize.small,
    lineHeight: 20,
    fontWeight: 700,
  },
  default: {
    fontSize: FontSize.body,
    lineHeight: 24,
    fontWeight: 500,
  },
  title: {
    fontSize: FontSize.title,
    fontWeight: 600,
    lineHeight: 52,
  },
  subtitle: {
    fontSize: FontSize.subtitle,
    lineHeight: 44,
    fontWeight: 600,
  },
  link: {
    lineHeight: 30,
    fontSize: FontSize.small,
  },
  linkPrimary: {
    lineHeight: 30,
    fontSize: FontSize.small,
    color: MotorColors.action,
  },
  code: {
    fontFamily: Fonts.mono,
    fontWeight: Platform.select({ android: 700 }) ?? 500,
    fontSize: FontSize.code,
  },
});
