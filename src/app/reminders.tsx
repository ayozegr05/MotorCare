import { Stack, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { ComingSoonTag } from '@/components/coming-soon';
import { AppIcon } from '@/components/app-icon';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Spacing } from '@/constants/theme';

/**
 * Reminders tab — a real section of the app, honestly marked as coming soon
 * until the notifications feature lands.
 */
export default function RemindersScreen() {
  const { t } = useTranslation();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader
          title={t('settings.reminders')}
          onBack={() => router.replace('/')}
          leading={<AppIcon name="bell" size={32} color={MotorColors.onPetroleum} />}
        />
        <View style={styles.content}>
          <ThemedView style={styles.centered}>
            <View style={styles.emptyIconWrap}>
              <AppIcon name="bell" size={52} color={MotorColors.textSecondary} />
            </View>
            <ComingSoonTag />
            <ThemedText type="small" themeColor="textSecondary" style={styles.centeredText}>
              {t('settings.reminders')}
            </ThemedText>
          </ThemedView>
        </View>
        <BottomNavBar active="reminders" />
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
  content: {
    flex: 1,
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.three,
    paddingHorizontal: Spacing.four,
    backgroundColor: 'transparent',
  },
  centeredText: {
    textAlign: 'center',
  },
  emptyIconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: `${MotorColors.petroleum}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
});
