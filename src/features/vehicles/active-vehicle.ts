/**
 * Active vehicle preference.
 *
 * The active vehicle is an app preference, not domain history, so it lives in
 * AsyncStorage (like the language preference). Integrity rule: the stored id
 * must always resolve to an existing, non-archived vehicle — enforced by
 * `resolveActiveVehicleId`, which self-heals by clearing a dangling value.
 * Reads stay error-tolerant; writes propagate failures to the caller.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { getVehicleById, type VehicleDatabase } from '@/features/vehicles/repository';

const ACTIVE_VEHICLE_KEY = '@motorcare/active-vehicle-id';

export async function loadActiveVehicleId(): Promise<number | null> {
  try {
    const raw = await AsyncStorage.getItem(ACTIVE_VEHICLE_KEY);
    if (raw === null) {
      return null;
    }
    const id = Number(raw);
    if (Number.isInteger(id) && id > 0) {
      return id;
    }
    await AsyncStorage.removeItem(ACTIVE_VEHICLE_KEY);
    return null;
  } catch {
    return null;
  }
}

/**
 * Persists the active vehicle id. Failures propagate so callers can surface a
 * translated error and keep the UI honest — a selection that could not be
 * saved must never be presented as confirmed.
 */
export async function saveActiveVehicleId(id: number): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_VEHICLE_KEY, String(id));
}

export async function clearActiveVehicleId(): Promise<void> {
  try {
    await AsyncStorage.removeItem(ACTIVE_VEHICLE_KEY);
  } catch {
    // Best-effort preference persistence.
  }
}

/**
 * Returns the active vehicle id if it still points to an existing,
 * non-archived vehicle; clears the stored value and returns null otherwise.
 */
export async function resolveActiveVehicleId(db: VehicleDatabase): Promise<number | null> {
  const id = await loadActiveVehicleId();
  if (id === null) {
    return null;
  }
  const vehicle = getVehicleById(db, id);
  if (!vehicle || vehicle.archivedAt !== null) {
    await clearActiveVehicleId();
    return null;
  }
  return id;
}
