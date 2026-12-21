import { Stack, router } from 'expo-router';
import { Alert, StyleSheet } from 'react-native';
import { useTranslation } from 'react-i18next';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ThemedView } from '@/components/themed-view';
import { MaxContentWidth, Spacing } from '@/constants/theme';
import { getDatabase } from '@/db/database';
import { resolveActiveVehicleId, saveActiveVehicleId } from '@/features/vehicles/active-vehicle';
import { createVehicle } from '@/features/vehicles/repository';
import { VehicleForm } from '@/features/vehicles/vehicle-form';

export default function NewVehicleScreen() {
  const { t } = useTranslation();

  return (
    <ThemedView style={styles.container}>
      <Stack.Screen options={{ title: t('vehicles.createTitle') }} />
      <SafeAreaView style={styles.safeArea} edges={['bottom', 'left', 'right']}>
        <VehicleForm
          submitLabel={t('common.save')}
          onSubmit={async (data) => {
            const db = getDatabase();
            const created = createVehicle(db, data);
            // First vehicle becomes active automatically when none is set. A
            // failed preference write must not block creation nor pretend the
            // vehicle was marked active — the garage shows it without the
            // badge so it can be set explicitly.
            try {
              if ((await resolveActiveVehicleId(db)) === null) {
                await saveActiveVehicleId(created.id);
              }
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
  },
  safeArea: {
    flex: 1,
    width: '100%',
    maxWidth: MaxContentWidth,
    paddingHorizontal: Spacing.three,
  },
});
