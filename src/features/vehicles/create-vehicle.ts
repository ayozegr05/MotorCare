import {
  hasOilMaintenanceConfig,
  saveOilMaintenanceConfig,
  type OilMaintenanceConfig,
} from '@/features/maintenance/oil-intervals';
import type { MaintenanceDatabase } from '@/features/maintenance/repository';
import { createVehicle } from '@/features/vehicles/repository';
import type { NewVehicle, Vehicle } from '@/features/vehicles/types';

/**
 * Creates a vehicle together with its optional oil-maintenance config in one
 * transaction. If the config write fails, the vehicle insert rolls back too —
 * a silent partial creation is worse than an honest failure. An all-null
 * config writes nothing (same "no row" = "nothing configured" rule as the
 * edit flow).
 */
export function createVehicleWithOilConfig(
  db: MaintenanceDatabase,
  vehicle: NewVehicle,
  oilConfig: OilMaintenanceConfig | null,
): Vehicle {
  let created: Vehicle | null = null;
  db.withTransactionSync(() => {
    created = createVehicle(db, vehicle);
    if (oilConfig !== null && hasOilMaintenanceConfig(oilConfig)) {
      saveOilMaintenanceConfig(db, created.id, oilConfig);
    }
  });
  if (!created) {
    throw new Error('Vehicle creation did not return a row');
  }
  return created;
}
