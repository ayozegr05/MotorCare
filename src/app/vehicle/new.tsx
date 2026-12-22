import { Stack, router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ScreenHeader } from '@/components/screen-header';
import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, MotorColors } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { ensureActiveVehicleId } from '@/features/vehicles/active-vehicle';
import { createVehicle } from '@/features/vehicles/repository';
import { VehicleForm } from '@/features/vehicles/vehicle-form';

export default function NewVehicleScreen() {
  const { t } = useTranslation();

  return (
    <ThemedView style={styles.container}>
      {/* In-screen petroleum header per docs/DESIGN.md; stack header off. */}
      <Stack.Screen options={{ headerShown: false }} />
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom', 'left', 'right']}>
        <ScreenHeader title={t('vehicles.createTitle')} onBack={router.back} />
        <VehicleForm
          submitLabel={t('common.save')}
          onSubmit={async (data) => {
            const db = getDatabase();
            const created = createVehicle(db, data);
            // First vehicle becomes active automatically when none is set. A
            // failed preference read or write must not block creation nor
            // pretend the vehicle was marked active — and a read failure must
            // never trigger an auto-selection that would overwrite an
            // existing stored preference.
            try {
              await ensureActiveVehicleId(db, created.id);
            } catch (error) {
              console.error('Active vehicle preference could not be saved', error);
              Alert.alert(t('states.errorTitle'), t('vehicles.setActiveError'));
            }
            router.back();
          }}
        />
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
});
