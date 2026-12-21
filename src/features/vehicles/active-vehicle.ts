/**
 * Active vehicle preference.
 *
 * The active vehicle is an app preference, not domain history, so it lives in
 * AsyncStorage (like the language preference). Integrity rule: the stored id
 * must always resolve to an existing, non-archived vehicle — enforced by
 * `resolveActiveVehicleId`, which self-heals by clearing a dangling value.
 * Both read and write failures propagate so callers can surface them
 * honestly; only the writes themselves are fallible operations.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { getVehicleById, type VehicleDatabase } from '@/features/vehicles/repository';

const ACTIVE_VEHICLE_KEY = '@motorcare/active-vehicle-id';

/**
 * Loads the stored active vehicle id. Returns null when nothing is stored or
 * the stored value is invalid (self-healing cleanup). Storage read failures
 * propagate: a transient error must never be mistaken for an empty
 * preference, which would trigger an incorrect auto-selection.
 */
export async function loadActiveVehicleId(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(ACTIVE_VEHICLE_KEY);
  if (raw === null) {
    return null;
  }
  const id = Number(raw);
  if (Number.isInteger(id) && id > 0) {
    return id;
  }
  try {
    await AsyncStorage.removeItem(ACTIVE_VEHICLE_KEY);
  } catch {
    // Best-effort cleanup of an invalid value.
  }
  return null;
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
 * Read failures propagate so callers can tell "no preference" from "could
 * not read the preference".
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

/**
 * Marks `vehicleId` as active only when no active preference exists yet —
 * used right after creating a vehicle so the first one becomes active. A
 * read failure propagates instead of triggering an auto-selection that would
 * overwrite an existing stored preference.
 */
export async function ensureActiveVehicleId(db: VehicleDatabase, vehicleId: number): Promise<void> {
  if ((await resolveActiveVehicleId(db)) === null) {
    await saveActiveVehicleId(vehicleId);
  }
}
