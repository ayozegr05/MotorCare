import { Stack, router } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { LanguageSelector } from '@/components/language-selector';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Radii, Shadows, Spacing } from '@/constants/theme';

/**
 * Settings screen — hosts the language preference moved out of the garage
 * plus a prepared section for future preferences (no fake controls yet).
 */
export default function SettingsScreen() {
  const { t } = useTranslation();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader title={t('settings.title')} onBack={() => router.replace('/')} />
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={styles.list}
          keyboardShouldPersistTaps="handled"
        >
          <LanguageSelector />
          <View style={styles.card}>
            <ThemedText type="smallBold" style={styles.cardHeading}>
              {t('settings.preferences')}
            </ThemedText>
            <ThemedText type="small" themeColor="textSecondary">
              {t('settings.preferencesEmpty')}
            </ThemedText>
          </View>
        </ScrollView>
        <BottomNavBar active="more" />
      </SafeAreaView>
    </ThemedView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    backgroundColor: MotorColors.background,
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
  },
  scroll: {
    flex: 1,
  },
  list: {
    gap: Spacing.three,
    paddingHorizontal: Spacing.three,
    paddingTop: Spacing.three,
    paddingBottom: Spacing.six,
  },
  card: {
    backgroundColor: MotorColors.surface,
    borderColor: MotorColors.border,
    borderWidth: 1,
    borderRadius: Radii.card,
    padding: Spacing.three,
    gap: Spacing.half,
    ...Shadows.card,
  },
  cardHeading: {
    marginBottom: Spacing.one,
    color: MotorColors.text,
  },
});
