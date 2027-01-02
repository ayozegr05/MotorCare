/**
 * React hooks bridging vehicle persistence and screens.
 *
 * Plain React state — no global state library. `useFocusEffect` reloads data
 * whenever a screen regains focus, which is sufficient for a local-first app
 * where every mutation goes through this device's own screens.
 */

import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';

import { getDatabase } from '@/db/database';
import { resolveActiveVehicleIds, setVehicleActive } from '@/features/vehicles/active-vehicle';
import { getVehicleById, listVehicles } from '@/features/vehicles/repository';
import type { Vehicle } from '@/features/vehicles/types';

export interface GarageState {
  vehicles: Vehicle[];
  /** Vehicles marked as "in use" — several can be active at once. */
  activeVehicleIds: number[];
  loading: boolean;
  error: boolean;
  /** True when the last set-active preference write failed. */
  actionError: boolean;
}

export function useGarage() {
  const [state, setState] = useState<GarageState>({
    vehicles: [],
    activeVehicleIds: [],
    loading: true,
    error: false,
    actionError: false,
  });

  const refresh = useCallback(async () => {
    try {
      const db = getDatabase();
      const vehicles = listVehicles(db);
      const activeVehicleIds = await resolveActiveVehicleIds(db);
      setState({ vehicles, activeVehicleIds, loading: false, error: false, actionError: false });
    } catch (loadError) {
      console.error('Vehicle garage could not be loaded', loadError);
      setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const setActive = useCallback(
    async (id: number, active: boolean): Promise<boolean> => {
      try {
        await setVehicleActive(id, active);
        await refresh();
        return true;
      } catch (error) {
        // The stored set is unchanged — the card keeps its previous toggle
        // state so the selection is never presented as confirmed.
        console.error('Active vehicle preference could not be saved', error);
        setState((s) => ({ ...s, actionError: true }));
        return false;
      }
    },
    [refresh],
  );

  return { ...state, refresh, setActive };
}

export interface VehicleState {
  vehicle: Vehicle | null;
  isActive: boolean;
  loading: boolean;
  error: boolean;
  /** True when the last set-active preference write failed. */
  actionError: boolean;
}

export function useVehicle(id: number) {
  const [state, setState] = useState<VehicleState>({
    vehicle: null,
    isActive: false,
    loading: true,
    error: false,
    actionError: false,
  });

  const refresh = useCallback(async () => {
    try {
      const db = getDatabase();
      const stored = getVehicleById(db, id);
      /* Archived vehicles are treated as missing: archiving is a soft delete
       * with no restore path, so no screen may surface them as live. */
      const vehicle = stored !== null && stored.archivedAt === null ? stored : null;
      const activeVehicleIds = await resolveActiveVehicleIds(db);
      setState({
        vehicle,
        isActive: vehicle !== null && activeVehicleIds.includes(id),
        loading: false,
        error: false,
        actionError: false,
      });
    } catch (loadError) {
      console.error('Vehicle could not be loaded', loadError);
      setState((s) => ({ ...s, loading: false, error: true }));
    }
  }, [id]);

  useFocusEffect(
    useCallback(() => {
      refresh();
    }, [refresh]),
  );

  const setActive = useCallback(
    async (active: boolean) => {
      try {
        await setVehicleActive(id, active);
        await refresh();
      } catch (error) {
        // The selection was not persisted — `isActive` stays false and the
        // screen surfaces `actionError` so the user can retry.
        console.error('Active vehicle preference could not be saved', error);
        setState((s) => ({ ...s, actionError: true }));
      }
    },
    [id, refresh],
  );

  return { ...state, refresh, setActive };
}
