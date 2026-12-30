import { Image, StyleSheet, View } from 'react-native';

import { LinearGradient } from 'expo-linear-gradient';

import { ThemedText } from '@/components/themed-text';
import { MotorColors, Spacing } from '@/constants/theme';

/**
 * Brand lockup for the petroleum headers — the app mark (white car + teal
 * wrench on transparent, cropped from the adaptive-icon foreground) beside
 * the MotorCare wordmark with its teal gradient underline. Rendered on every
 * screen so the brand reads beyond the garage home.
 */
export function BrandMark() {
  return (
    <View style={styles.row}>
      <Image
        source={require('../../assets/images/branding/motorcare-mark.png')}
        style={styles.mark}
      />
      <View style={styles.texts}>
        <ThemedText type="smallBold" style={styles.wordmark}>
          MotorCare
        </ThemedText>
        <LinearGradient
          colors={[MotorColors.action, `${MotorColors.action}00`]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={styles.underline}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: Spacing.two,
  },
  mark: {
    width: 22,
    height: 22,
  },
  texts: {
    gap: 2,
  },
  wordmark: {
    color: MotorColors.onPetroleum,
    fontSize: 15,
    letterSpacing: 0.4,
  },
  underline: {
    height: 3,
    width: '85%',
    borderRadius: 2,
  },
});
