import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import GarageScreen from '@/app/index';
import MaintenanceVehiclePickerScreen from '@/app/maintenance';
import VehicleMaintenanceScreen from '@/app/maintenance/vehicle/[id]';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import type { Vehicle } from '@/features/vehicles/types';
import { initTestI18n } from '@/i18n/test-i18n';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockSetActive = jest.fn<(id: number, active: boolean) => Promise<boolean>>();
const mockRefresh = jest.fn();

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    back: () => mockBack(),
  },
  useLocalSearchParams: () => ({ id: '7' }),
  useFocusEffect: jest.fn(),
}));

jest.mock('@/features/vehicles/active-vehicle', () => ({
  saveLastConsultedVehicleId: jest.fn(() => Promise.resolve()),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const seat: Vehicle = {
  id: 7,
  vehicleType: 'car',
  make: 'Seat',
  model: 'Ibiza',
  year: 1996,
  engine: '1.4',
  fuelType: 'petrol',
  odometerKm: 165550,
  preferredDistanceUnit: 'km',
  photoUri: null,
  notes: null,
  createdAt: '2026-01-01T00:00:00.000Z',
  updatedAt: '2026-01-01T00:00:00.000Z',
  archivedAt: null,
};

const mercedes: Vehicle = {
  ...seat,
  id: 2,
  make: 'Mercedes-Benz',
  model: 'GLS',
  year: 2023,
  odometerKm: 45000,
};

const ducati: Vehicle = {
  ...seat,
  id: 9,
  vehicleType: 'motorcycle',
  make: 'Ducati',
  model: 'Monster',
  year: 2021,
  odometerKm: 12000,
};

const oilRecord: MaintenanceRecord = {
  id: 3,
  vehicleId: 7,
  category: 'oil',
  oil: { oilType: '5W-30', oilFilter: null, oilFilterIncluded: true, liters: null },
  performedAt: '2025-12-20',
  odometerKm: 160180,
  cost: null,
  provider: null,
  atWorkshop: null,
  notes: null,
  createdAt: '2025-12-20T00:00:00.000Z',
  updatedAt: '2025-12-20T00:00:00.000Z',
};

interface GarageState {
  vehicles: Vehicle[];
  activeVehicleIds: number[];
  loading: boolean;
  error: boolean;
  actionError: boolean;
}

let mockGarageState: GarageState = {
  vehicles: [mercedes, seat, ducati],
  activeVehicleIds: [7],
  loading: false,
  error: false,
  actionError: false,
};

jest.mock('@/features/vehicles/use-vehicles', () => ({
  useGarage: () => ({
    ...mockGarageState,
    refresh: mockRefresh,
    setActive: mockSetActive,
  }),
}));

interface MaintenanceState {
  vehicle: Vehicle | null;
  records: MaintenanceRecord[];
  loading: boolean;
  error: boolean;
}

let mockMaintenanceState: MaintenanceState = {
  vehicle: seat,
  records: [oilRecord],
  loading: false,
  error: false,
};

jest.mock('@/features/maintenance/use-maintenance', () => ({
  useMaintenanceRecords: () => ({
    ...mockMaintenanceState,
    refresh: mockRefresh,
  }),
  useOilMaintenance: () => ({
    config: null,
    lastOilRecord: null,
    loading: false,
    error: false,
    refresh: jest.fn(),
  }),
}));

jest.mock('@/db/database', () => ({ getDatabase: jest.fn() }));

beforeAll(async () => {
  await initTestI18n('es');
});

beforeEach(() => {
  mockPush.mockClear();
  mockReplace.mockClear();
  mockBack.mockClear();
  mockSetActive.mockClear().mockResolvedValue(true);
  mockRefresh.mockClear();
  mockGarageState = {
    vehicles: [mercedes, seat, ducati],
    activeVehicleIds: [7],
    loading: false,
    error: false,
    actionError: false,
  };
  mockMaintenanceState = { vehicle: seat, records: [oilRecord], loading: false, error: false };
});

async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(element);
  });
  return renderer;
}

function allTexts(renderer: ReactTestRenderer): string[] {
  const out: string[] = [];
  const visit = (node: { children?: unknown[] }) => {
    for (const child of node.children ?? []) {
      if (typeof child === 'string') {
        out.push(child);
      } else if (child && typeof child === 'object') {
        visit(child as { children?: unknown[] });
      }
    }
  };
  visit(renderer.root as unknown as { children?: unknown[] });
  return out;
}

/** Vehicle card names in render order. */
function cardLabels(renderer: ReactTestRenderer): string[] {
  return renderer.root
    .findAll((n) => n.props?.vehicle)
    .map((n) => `${(n.props.vehicle as Vehicle).make} ${(n.props.vehicle as Vehicle).model}`);
}

function cardFor(renderer: ReactTestRenderer, vehicle: Vehicle) {
  return renderer.root.findAll((n) => n.props?.vehicle === vehicle)[0];
}

describe('MaintenanceVehiclePickerScreen', () => {
  it('shows the "Seleccionar vehículo" selector when opening the tab', async () => {
    const renderer = await render(createElement(MaintenanceVehiclePickerScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Seleccionar vehículo');
    const labels = cardLabels(renderer);
    expect(labels).toContain('Seat Ibiza');
    expect(labels).toContain('Mercedes-Benz GLS');
    expect(labels).toContain('Ducati Monster');
  });

  it('puts active vehicles first with the ACTIVO chip', async () => {
    mockGarageState.activeVehicleIds = [9, 7];
    const renderer = await render(createElement(MaintenanceVehiclePickerScreen));
    const texts = allTexts(renderer);
    const labels = cardLabels(renderer);
    // Both actives lead (stable order among them), then the rest.
    expect(labels.slice(0, 2)).toEqual(['Seat Ibiza', 'Ducati Monster']);
    expect(labels[2]).toBe('Mercedes-Benz GLS');
    expect(texts).toContain('ACTIVO');
    // Picker cards never offer the active toggle — consulting is not "using".
    expect(texts).not.toContain('Marcar como activo');
    expect(texts).not.toContain('Quitar como activo');
  });

  it('selecting a card records last-consulted and opens its maintenance', async () => {
    const saveLast = jest.requireMock<{ saveLastConsultedVehicleId: jest.Mock }>(
      '@/features/vehicles/active-vehicle',
    ).saveLastConsultedVehicleId;
    const renderer = await render(createElement(MaintenanceVehiclePickerScreen));
    const card = cardFor(renderer, mercedes);
    expect(card).toBeDefined();
    await act(async () => {
      card.props.onPress();
    });
    expect(saveLast).toHaveBeenCalledWith(2);
    // Consulting never marks the vehicle active — that is a garage toggle.
    expect(mockSetActive).not.toHaveBeenCalled();
    expect(mockPush).toHaveBeenCalledWith('/maintenance/vehicle/2');
  });

  it('shows the empty state when there are no vehicles', async () => {
    mockGarageState = { ...mockGarageState, vehicles: [], activeVehicleIds: [] };
    const renderer = await render(createElement(MaintenanceVehiclePickerScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Aún no hay vehículos');
  });

  it('shows the error state with retry', async () => {
    mockGarageState = { ...mockGarageState, error: true };
    const renderer = await render(createElement(MaintenanceVehiclePickerScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Reintentar');
  });
});

describe('GarageScreen — active ordering and multi-active toggle', () => {
  it('shows active vehicles first, keeping a stable order for the rest', async () => {
    const renderer = await render(createElement(GarageScreen));
    const labels = cardLabels(renderer);
    expect(labels.indexOf('Seat Ibiza')).toBe(0);
    expect(labels.indexOf('Mercedes-Benz GLS')).toBe(1);
    expect(labels.indexOf('Ducati Monster')).toBe(2);
  });

  it('marks an inactive vehicle active without unmarking the others', async () => {
    const renderer = await render(createElement(GarageScreen));
    const card = cardFor(renderer, mercedes);
    await act(async () => {
      card.props.onToggleActive();
    });
    expect(mockSetActive).toHaveBeenCalledWith(2, true);
  });

  it('unmarks an active vehicle, keeping the rest of the set', async () => {
    const renderer = await render(createElement(GarageScreen));
    const card = cardFor(renderer, seat);
    await act(async () => {
      card.props.onToggleActive();
    });
    expect(mockSetActive).toHaveBeenCalledWith(7, false);
    const texts = allTexts(renderer);
    expect(texts).toContain('Quitar como activo');
  });
});

describe('VehicleMaintenanceScreen — contextual history', () => {
  it('opens the chosen vehicle with its records and header', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Seat Ibiza');
    expect(texts).toContain('Mantenimiento');
  });

  it('keeps the five approved category filters plus "Todas"', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const texts = allTexts(renderer);
    for (const label of ['Todas', 'Aceite', 'Frenos', 'Neumáticos', 'Piezas', 'Taller']) {
      expect(texts).toContain(label);
    }
    expect(texts).not.toContain('Inspección');
  });

  it('creates new records scoped to the contextual vehicle', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const fab = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Registrar mantenimiento');
    expect(fab).toBeDefined();
    await act(async () => {
      fab?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/new?vehicleId=7');
  });
});
