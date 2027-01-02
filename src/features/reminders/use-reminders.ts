/**
 * React hook bridging reminder computation and screens.
 *
 * Same pattern as the rest of the app: plain React state, `useFocusEffect`
 * reloads whenever the screen regains focus. Reads are synchronous SQLite
 * queries — cheap enough for the per-vehicle fan-out in a local-first app.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getDatabase } from '@/db/database';
import { getOilMaintenanceConfig, getOilReminderFlags } from '@/features/maintenance/oil-intervals';
import {
  getLatestMaintenanceRecordForCategory,
  getMaintenanceRecordById,
} from '@/features/maintenance/repository';
import { listManualRemindersForVehicle } from '@/features/reminders/repository';
import { computeVehicleReminders } from '@/features/reminders/schedule';
import type { ReminderEntry } from '@/features/reminders/types';
import type { Vehicle } from '@/features/vehicles/types';
import { localCalendarDate } from '@/lib/format';

export interface ReminderGroupState {
  vehicle: Vehicle;
  reminders: ReminderEntry[];
}

export interface RemindersState {
  groups: ReminderGroupState[];
  loading: boolean;
  error: boolean;
}

/**
 * Computes the reminder list for the given vehicles — only vehicles that
 * actually have reminders produce a group; a vehicle with no oil config and
 * no manual reminders simply has nothing to show.
 */
export function useReminders(listedVehicles: Vehicle[]): RemindersState & {
  refresh: () => void;
} {
  const [state, setState] = useState<RemindersState>({ groups: [], loading: true, error: false });

  /* Keyed by the vehicle ids + odometers so the list recomputes when the
   * garage refresh lands or an odometer moves a km target. */
  const vehiclesKey = listedVehicles.map((v) => `${v.id}:${v.odometerKm}`).join(',');

  const refresh = useCallback(() => {
    try {
      const db = getDatabase();
      const today = localCalendarDate();
      const groups: ReminderGroupState[] = [];
      for (const vehicle of listedVehicles) {
        const manualReminders = listManualRemindersForVehicle(db, vehicle.id);
        /* Linked records are the cadence baseline once they exist — load
         * them all up front so the computation stays pure. */
        const linkedRecords = new Map();
        for (const manual of manualReminders) {
          if (manual.lastRecordId != null && !linkedRecords.has(manual.lastRecordId)) {
            const record = getMaintenanceRecordById(db, manual.lastRecordId);
            if (record) {
              linkedRecords.set(manual.lastRecordId, record);
            }
          }
        }
        const reminders = computeVehicleReminders({
          vehicle,
          config: getOilMaintenanceConfig(db, vehicle.id),
          reminderFlags: getOilReminderFlags(db, vehicle.id),
          lastOilRecord: getLatestMaintenanceRecordForCategory(db, vehicle.id, 'oil'),
          manualReminders,
          linkedRecords,
          today,
        });
        if (reminders.length > 0) {
          groups.push({ vehicle, reminders });
        }
      }
      setState({ groups, loading: false, error: false });
    } catch (loadError) {
      console.error('Reminders could not be loaded', loadError);
      setState((s) => ({ ...s, loading: false, error: true }));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- vehiclesKey is the stable fingerprint of listedVehicles
  }, [vehiclesKey]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return { ...state, refresh };
}
