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
import { resolveActiveVehicleId, saveActiveVehicleId } from '@/features/vehicles/active-vehicle';
import { getVehicleById, listVehicles } from '@/features/vehicles/repository';
import type { Vehicle } from '@/features/vehicles/types';

export interface GarageState {
  vehicles: Vehicle[];
  activeVehicleId: number | null;
  loading: boolean;
  error: boolean;
  /** True when the last set-active preference write failed. */
  actionError: boolean;
}

export function useGarage() {
  const [state, setState] = useState<GarageState>({
    vehicles: [],
    activeVehicleId: null,
    loading: true,
    error: false,
    actionError: false,
  });

  const refresh = useCallback(async () => {
    try {
      const db = getDatabase();
      const vehicles = listVehicles(db);
      const activeVehicleId = await resolveActiveVehicleId(db);
      setState({ vehicles, activeVehicleId, loading: false, error: false, actionError: false });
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
    async (id: number) => {
      try {
        await saveActiveVehicleId(id);
        await refresh();
      } catch (error) {
        // The stored active id is unchanged — the card keeps showing
        // "set active" so the selection is never presented as confirmed.
        console.error('Active vehicle preference could not be saved', error);
        setState((s) => ({ ...s, actionError: true }));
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
      const vehicle = getVehicleById(db, id);
      const activeVehicleId = await resolveActiveVehicleId(db);
      setState({
        vehicle,
        isActive: vehicle !== null && activeVehicleId === id,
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

  const setActive = useCallback(async () => {
    try {
      await saveActiveVehicleId(id);
      await refresh();
    } catch (error) {
      // The selection was not persisted — `isActive` stays false and the
      // screen surfaces `actionError` so the user can retry.
      console.error('Active vehicle preference could not be saved', error);
      setState((s) => ({ ...s, actionError: true }));
    }
  }, [id, refresh]);

  return { ...state, refresh, setActive };
}
