/**
 * React hook bridging maintenance persistence and the section screen.
 *
 * Plain React state — no global state library. `useFocusEffect` reloads
 * whenever the screen regains focus, which is sufficient for a local-first
 * app where every mutation goes through this device's own screens.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getDatabase } from '@/db/database';
import {
  getOilMaintenanceConfig,
  type OilMaintenanceConfig,
} from '@/features/maintenance/oil-intervals';
import {
  getLatestMaintenanceRecordForCategory,
  getMaintenanceRecordById,
  listMaintenanceRecordsForVehicle,
  type MaintenanceDatabase,
} from '@/features/maintenance/repository';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import { resolveActiveVehicleId } from '@/features/vehicles/active-vehicle';
import { getVehicleById, type VehicleDatabase } from '@/features/vehicles/repository';
import type { Vehicle } from '@/features/vehicles/types';

export type MaintenanceScreenDatabase = VehicleDatabase & MaintenanceDatabase;

export interface MaintenanceData {
  /** Active vehicle the records belong to; null when none is selected. */
  vehicle: Vehicle | null;
  records: MaintenanceRecord[];
}

/**
 * Resolves the active vehicle and loads its maintenance records. A vehicle
 * that resolves as missing or archived surfaces as `vehicle: null` — the
 * screen shows an honest empty state rather than another vehicle's history.
 * Storage/database failures propagate so the screen can show error + retry.
 */
export async function loadMaintenanceData(db: MaintenanceScreenDatabase): Promise<MaintenanceData> {
  const activeId = await resolveActiveVehicleId(db);
  const vehicle = activeId === null ? null : getVehicleById(db, activeId);
  if (!vehicle) {
    return { vehicle: null, records: [] };
  }
  return { vehicle, records: listMaintenanceRecordsForVehicle(db, vehicle.id) };
}

export interface MaintenanceState extends MaintenanceData {
  loading: boolean;
  error: boolean;
}

export function useMaintenanceRecords() {
  const [state, setState] = useState<MaintenanceState>({
    vehicle: null,
    records: [],
    loading: true,
    error: false,
  });

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: false }));
    try {
      const data = await loadMaintenanceData(getDatabase());
      setState({ ...data, loading: false, error: false });
    } catch (loadError) {
      console.error('Maintenance records could not be loaded', loadError);
      setState((s) => ({ ...s, error: true }));
    } finally {
      setState((s) => ({ ...s, loading: false }));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return { ...state, refresh };
}

export interface OilMaintenanceData {
  /** Interval config for the vehicle; null when nothing is configured. */
  config: OilMaintenanceConfig | null;
  /** Latest `oil` record — the schedule baseline; null when none exists. */
  lastOilRecord: MaintenanceRecord | null;
}

/**
 * Loads the oil-interval config and schedule baseline for one vehicle —
 * already scoped by `vehicle_id`, so a different vehicle's config or records
 * can never leak in. Failures propagate for error + retry.
 */
export async function loadOilMaintenanceData(
  db: MaintenanceDatabase,
  vehicleId: number,
): Promise<OilMaintenanceData> {
  return {
    config: getOilMaintenanceConfig(db, vehicleId),
    lastOilRecord: getLatestMaintenanceRecordForCategory(db, vehicleId, 'oil'),
  };
}

export interface OilMaintenanceState extends OilMaintenanceData {
  loading: boolean;
  error: boolean;
}

export function useOilMaintenance(vehicleId: number) {
  const [state, setState] = useState<OilMaintenanceState>({
    config: null,
    lastOilRecord: null,
    loading: true,
    error: false,
  });

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: false }));
    try {
      const data = await loadOilMaintenanceData(getDatabase(), vehicleId);
      setState({ ...data, loading: false, error: false });
    } catch (loadError) {
      console.error('Oil maintenance data could not be loaded', loadError);
      setState((s) => ({ ...s, error: true }));
    } finally {
      setState((s) => ({ ...s, loading: false }));
    }
  }, [vehicleId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return { ...state, refresh };
}

export interface MaintenanceRecordData {
  /** Active vehicle the record must belong to; null when none is selected. */
  vehicle: Vehicle | null;
  /** The requested record; null when missing or owned by another vehicle. */
  record: MaintenanceRecord | null;
}

/**
 * Loads one record scoped to the active vehicle. A record that does not exist
 * or belongs to a different vehicle surfaces as `record: null` — the screen
 * shows an honest not-found state and never exposes another vehicle's data.
 * Storage/database failures propagate so the screen can show error + retry.
 */
export async function loadMaintenanceRecordData(
  db: MaintenanceScreenDatabase,
  recordId: number,
): Promise<MaintenanceRecordData> {
  const activeId = await resolveActiveVehicleId(db);
  const vehicle = activeId === null ? null : getVehicleById(db, activeId);
  if (!vehicle) {
    return { vehicle: null, record: null };
  }
  const record = getMaintenanceRecordById(db, recordId);
  return { vehicle, record: record && record.vehicleId === vehicle.id ? record : null };
}

export interface MaintenanceRecordState extends MaintenanceRecordData {
  loading: boolean;
  error: boolean;
}

export function useMaintenanceRecord(recordId: number) {
  const [state, setState] = useState<MaintenanceRecordState>({
    vehicle: null,
    record: null,
    loading: true,
    error: false,
  });

  const refresh = useCallback(async () => {
    setState((s) => ({ ...s, loading: true, error: false }));
    try {
      const data = await loadMaintenanceRecordData(getDatabase(), recordId);
      setState({ ...data, loading: false, error: false });
    } catch (loadError) {
      console.error('Maintenance record could not be loaded', loadError);
      setState((s) => ({ ...s, error: true }));
    } finally {
      setState((s) => ({ ...s, loading: false }));
    }
  }, [recordId]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  return { ...state, refresh };
}
