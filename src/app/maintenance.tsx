import { Stack, router } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { WrenchIcon } from '@/components/nav-icons';
import { ScreenHeader } from '@/components/screen-header';
import { ThemedText } from '@/components/themed-text';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors, Spacing } from '@/constants/theme';

/**
 * Honest placeholder for the Maintenance section — no invented data, cards
 * or statuses. Real maintenance features land in later phases (ROADMAP).
 */
export default function MaintenanceScreen() {
  const { t } = useTranslation();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader title={t('maintenance.title')} onBack={() => router.replace('/')} />
        <View style={styles.centered}>
          <View style={styles.iconWrap}>
            <WrenchIcon size={52} color={MotorColors.petroleum} />
          </View>
          <ThemedText type="default" style={styles.title}>
            {t('maintenance.comingSoonTitle')}
          </ThemedText>
          <ThemedText type="small" themeColor="textSecondary" style={styles.body}>
            {t('maintenance.comingSoonBody')}
          </ThemedText>
        </View>
        <BottomNavBar active="maintenance" />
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
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: Spacing.two,
    paddingHorizontal: Spacing.four,
  },
  iconWrap: {
    width: 96,
    height: 96,
    borderRadius: 48,
    backgroundColor: `${MotorColors.petroleum}14`,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: Spacing.two,
  },
  title: {
    fontWeight: 700,
    color: MotorColors.text,
    textAlign: 'center',
  },
  body: {
    textAlign: 'center',
  },
});
