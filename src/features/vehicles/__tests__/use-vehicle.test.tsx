/**
 * `useVehicle` must treat archived vehicles as missing: archiving is a soft
 * delete with no restore UI, so no screen may surface them as live.
 * Regression test — after deleting a vehicle its detail screen kept rendering
 * the ghost because `getVehicleById` does not filter `archived_at`.
 */
import { beforeEach, describe, expect, it, jest } from '@jest/globals';
import React, { useEffect } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import type { Vehicle } from '@/features/vehicles/types';

const vehicleRow = {
  id: 7,
  vehicle_type: 'car',
  make: 'SEAT',
  model: 'Ibiza 6K',
  year: 1996,
  engine: '1.4',
  fuel_type: 'petrol',
  odometer_km: 275370,
  preferred_distance_unit: 'km',
  photo_uri: null,
  notes: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
  archived_at: null as string | null,
};

let currentRow: typeof vehicleRow | null = vehicleRow;
const mockDb = {
  runSync: () => ({ lastInsertRowId: 7 }),
  getAllSync: () => [],
  getFirstSync: () => currentRow,
  withTransactionSync: (task: () => void) => task(),
};

jest.mock('@/db/database', () => ({ getDatabase: jest.fn(() => mockDb) }));
jest.mock('expo-router', () => ({
  useFocusEffect: (effect: () => void) => {
    // Minimal focus mock: the callback runs as a plain effect. React is
    // required lazily because jest.mock factories cannot close over imports.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    require('react').useEffect(effect, [effect]);
  },
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

// Required after the mocks so the hook picks them up.
// eslint-disable-next-line @typescript-eslint/no-require-imports
const vehiclesModule = require('@/features/vehicles/use-vehicles');
const { useVehicle } = vehiclesModule as typeof import('@/features/vehicles/use-vehicles');

interface Probe {
  vehicle: Vehicle | null;
  loading: boolean;
}
/* Object-boxed so the probe writes a property instead of reassigning an
 * outer variable (react-compiler rule). */
const probe: { latest: Probe | null } = { latest: null };

function ProbeComponent({ id }: { id: number }) {
  const state = useVehicle(id);
  useEffect(() => {
    probe.latest = { vehicle: state.vehicle, loading: state.loading };
  });
  return null;
}

async function renderProbe(id = 7): Promise<ReactTestRenderer> {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(React.createElement(ProbeComponent, { id }));
  });
  // Flush the async refresh pass.
  await act(async () => {});
  return renderer;
}

describe('useVehicle', () => {
  beforeEach(() => {
    currentRow = { ...vehicleRow, archived_at: null };
  });

  it('returns a live vehicle normally', async () => {
    await renderProbe();
    expect(probe.latest?.loading).toBe(false);
    expect(probe.latest?.vehicle?.id).toBe(7);
  });

  it('treats an archived vehicle as missing', async () => {
    currentRow = { ...vehicleRow, archived_at: '2026-01-02T00:00:00.000Z' };
    await renderProbe();
    expect(probe.latest?.loading).toBe(false);
    expect(probe.latest?.vehicle).toBeNull();
  });
});
