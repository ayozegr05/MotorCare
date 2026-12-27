/**
 * Vehicle selection preferences.
 *
 * Two app preferences live in AsyncStorage (not domain history, like the
 * language preference):
 *
 * - `active-vehicle-ids`: the set of vehicles the user marks as "in use".
 *   Several vehicles can be active at once — "active" only means "I use this
 *   vehicle". Ordering helpers put active vehicles first.
 * - `last-vehicle-id`: the vehicle consulted most recently, used as the
 *   fallback context for flows launched without an explicit vehicle.
 *
 * Integrity rule: stored ids must always resolve to existing, non-archived
 * vehicles — enforced by the `resolve*` helpers, which self-heal by dropping
 * dangling values. The legacy single-id preference migrates into the set on
 * first read. Read and write failures propagate so callers can surface them
 * honestly; only the writes themselves are fallible operations.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

import { getVehicleById, type VehicleDatabase } from '@/features/vehicles/repository';

const ACTIVE_VEHICLE_IDS_KEY = '@motorcare/active-vehicle-ids';
const LAST_VEHICLE_KEY = '@motorcare/last-vehicle-id';
const LEGACY_ACTIVE_VEHICLE_KEY = '@motorcare/active-vehicle-id';

function isValidId(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value > 0;
}

/**
 * Loads the stored active vehicle ids. Migrates the legacy single-id
 * preference on first read, dedupes and drops malformed entries, and
 * self-heals corrupted JSON. Storage read failures propagate: a transient
 * error must never be mistaken for an empty preference.
 */
export async function loadActiveVehicleIds(): Promise<number[]> {
  const raw = await AsyncStorage.getItem(ACTIVE_VEHICLE_IDS_KEY);
  if (raw === null) {
    const legacy = await AsyncStorage.getItem(LEGACY_ACTIVE_VEHICLE_KEY);
    if (legacy === null) {
      return [];
    }
    const id = Number(legacy);
    try {
      await AsyncStorage.removeItem(LEGACY_ACTIVE_VEHICLE_KEY);
    } catch {
      // Best-effort cleanup of the migrated key.
    }
    if (!isValidId(id)) {
      return [];
    }
    const migrated = [id];
    await AsyncStorage.setItem(ACTIVE_VEHICLE_IDS_KEY, JSON.stringify(migrated));
    return migrated;
  }
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) {
      throw new Error('not an array');
    }
    return [...new Set(parsed.filter(isValidId))];
  } catch {
    try {
      await AsyncStorage.removeItem(ACTIVE_VEHICLE_IDS_KEY);
    } catch {
      // Best-effort cleanup of a corrupted preference.
    }
    return [];
  }
}

/**
 * Persists the active vehicle id set. Failures propagate so callers can
 * surface a translated error and keep the UI honest — a selection that could
 * not be saved must never be presented as confirmed.
 */
export async function saveActiveVehicleIds(ids: number[]): Promise<void> {
  await AsyncStorage.setItem(ACTIVE_VEHICLE_IDS_KEY, JSON.stringify(ids));
}

/**
 * Adds or removes `id` from the active set. Failures propagate.
 */
export async function setVehicleActive(id: number, active: boolean): Promise<void> {
  const ids = await loadActiveVehicleIds();
  const next = active ? [...new Set([...ids, id])] : ids.filter((v) => v !== id);
  await saveActiveVehicleIds(next);
}

/**
 * Returns the stored active ids that still point to existing, non-archived
 * vehicles; drops dangling ids from the stored set. Read failures propagate.
 */
export async function resolveActiveVehicleIds(db: VehicleDatabase): Promise<number[]> {
  const ids = await loadActiveVehicleIds();
  const resolved = ids.filter((id) => {
    const vehicle = getVehicleById(db, id);
    return vehicle !== null && vehicle.archivedAt === null;
  });
  if (resolved.length !== ids.length) {
    await saveActiveVehicleIds(resolved);
  }
  return resolved;
}

/**
 * Marks `vehicleId` as active only when no active vehicles exist yet — used
 * right after creating a vehicle so the first one becomes active. A read
 * failure propagates instead of triggering an auto-selection that would
 * overwrite an existing stored preference.
 */
export async function ensureActiveVehicleId(db: VehicleDatabase, vehicleId: number): Promise<void> {
  if ((await resolveActiveVehicleIds(db)).length === 0) {
    await setVehicleActive(vehicleId, true);
  }
}

/**
 * Persists the last consulted vehicle id. Best-effort context for fallback
 * flows; failures propagate so callers can decide how to surface them.
 */
export async function saveLastConsultedVehicleId(id: number): Promise<void> {
  await AsyncStorage.setItem(LAST_VEHICLE_KEY, String(id));
}

/**
 * Loads the stored last-consulted vehicle id. Returns null when nothing is
 * stored or the stored value is invalid (self-healing cleanup).
 */
export async function loadLastConsultedVehicleId(): Promise<number | null> {
  const raw = await AsyncStorage.getItem(LAST_VEHICLE_KEY);
  if (raw === null) {
    return null;
  }
  const id = Number(raw);
  if (isValidId(id)) {
    return id;
  }
  try {
    await AsyncStorage.removeItem(LAST_VEHICLE_KEY);
  } catch {
    // Best-effort cleanup of an invalid value.
  }
  return null;
}

/**
 * Returns the last consulted vehicle id if it still points to an existing,
 * non-archived vehicle; clears the stored value and returns null otherwise.
 */
export async function resolveLastConsultedVehicleId(db: VehicleDatabase): Promise<number | null> {
  const id = await loadLastConsultedVehicleId();
  if (id === null) {
    return null;
  }
  const vehicle = getVehicleById(db, id);
  if (!vehicle || vehicle.archivedAt !== null) {
    try {
      await AsyncStorage.removeItem(LAST_VEHICLE_KEY);
    } catch {
      // Best-effort cleanup of a dangling value.
    }
    return null;
  }
  return id;
}
