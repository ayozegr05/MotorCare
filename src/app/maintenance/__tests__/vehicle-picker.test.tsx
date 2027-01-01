import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import GarageScreen from '@/app/index';
import MaintenanceVehiclePickerScreen from '@/app/maintenance';
import VehicleMaintenanceScreen from '@/app/maintenance/vehicle/[id]';
import MaintenanceCategoryScreen from '@/app/maintenance/vehicle/[id]/category/[bucket]';
import type { MaintenanceRecord } from '@/features/maintenance/types';
import type { Vehicle } from '@/features/vehicles/types';
import { initTestI18n } from '@/i18n/test-i18n';

const mockPush = jest.fn();
const mockReplace = jest.fn();
const mockBack = jest.fn();
const mockSetActive = jest.fn<(id: number, active: boolean) => Promise<boolean>>();
const mockRefresh = jest.fn();

let mockParams: Record<string, string> = { id: '7' };

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    replace: (...args: unknown[]) => mockReplace(...args),
    back: () => mockBack(),
  },
  useLocalSearchParams: () => mockParams,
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
  brakes: null,
  tires: null,
  parts: null,
  performedAt: '2025-12-20',
  odometerKm: 160180,
  cost: null,
  provider: null,
  atWorkshop: null,
  serviceLocation: 'unknown',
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

let mockOilState = {
  config: null as {
    oilType: string | null;
    oilChangeKm: number | null;
    oilChangeDays: number | null;
    levelCheckKm: number | null;
    levelCheckDays: number | null;
  } | null,
  lastOilRecord: null as MaintenanceRecord | null,
};

jest.mock('@/features/maintenance/use-maintenance', () => ({
  useMaintenanceRecords: () => ({
    ...mockMaintenanceState,
    refresh: mockRefresh,
  }),
  useOilMaintenance: () => ({
    ...mockOilState,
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
  mockParams = { id: '7' };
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
  mockOilState = { config: null, lastOilRecord: null };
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
    expect(texts.some((s) => s.startsWith('Seat Ibiza ·'))).toBe(true);
    expect(texts).toContain('Mantenimiento');
  });

  it('shows the "Próximo mantenimiento" card with an honest unconfigured state', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Próximo mantenimiento');
    // config is null in the mock — honest state, no invented targets.
    expect(texts).toContain('Sin intervalos de aceite configurados.');
  });

  it('registers an oil change from the featured card footer', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const button = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Registrar cambio');
    expect(button).toBeDefined();
    await act(async () => {
      button?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/new?vehicleId=7&category=oil');
  });

  it('lists the five maintenance categories with real counts — no chips', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Categorías de mantenimiento');
    for (const label of ['Aceite', 'Frenos', 'Neumáticos', 'Otras piezas', 'Taller']) {
      expect(texts).toContain(label);
    }
    // Empty categories show "Sin registros"; oil shows its latest record meta.
    expect(texts.filter((s) => s === 'Sin registros').length).toBe(4);
    expect(texts).toContain('Último cambio:');
    expect(texts.some((s) => s.includes('160.180'))).toBe(true);
    // Chips are gone: no "Todas", no "Inspección".
    expect(texts).not.toContain('Todas');
    expect(texts).not.toContain('Inspección');
  });

  it('opens the oil category screen from its row', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const row = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Aceite');
    expect(row).toBeDefined();
    await act(async () => {
      row?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/vehicle/7/category/oil');
  });

  it('opens the full chronological history from the bottom link', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const link = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Ver todo el historial');
    expect(link).toBeDefined();
    await act(async () => {
      link?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/vehicle/7/category/all');
  });

  it('opens the kebab menu with vehicle actions', async () => {
    const renderer = await render(createElement(VehicleMaintenanceScreen));
    const menu = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Menú');
    expect(menu).toBeDefined();
    await act(async () => {
      menu?.props.onPress();
    });
    const texts = allTexts(renderer);
    expect(texts).toEqual(expect.arrayContaining(['Ver vehículo', 'Cambiar vehículo']));
    expect(texts).not.toContain('Cancelar');
    const viewVehicle = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Ver vehículo');
    await act(async () => {
      viewVehicle?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/vehicle/7');
    // Each action closes the menu — reopen it for the next option.
    await act(async () => {
      menu?.props.onPress();
    });
    const changeVehicle = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Cambiar vehículo');
    await act(async () => {
      changeVehicle?.props.onPress();
    });
    expect(mockReplace).toHaveBeenCalledWith('/maintenance');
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

describe('MaintenanceCategoryScreen — per-category history', () => {
  function recordCards(renderer: ReactTestRenderer) {
    return renderer.root.findAll((n) => n.props?.record && n.props?.vehicle);
  }

  it('lists only oil records under Aceite', async () => {
    mockParams = { id: '7', bucket: 'oil' };
    const renderer = await render(createElement(MaintenanceCategoryScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Mantenimiento de aceite');
    expect(texts.some((s) => s.startsWith('Seat Ibiza ·'))).toBe(true);
    expect(recordCards(renderer)).toHaveLength(1);
    expect(texts).not.toContain('Sin registros en esta categoría.');
  });

  it('renders the oil vehicle card and oil history like the category mockup', async () => {
    mockParams = { id: '7', bucket: 'oil' };
    mockOilState = {
      config: {
        oilType: '10W40',
        oilChangeKm: 10000,
        oilChangeDays: null,
        levelCheckKm: null,
        levelCheckDays: null,
      },
      lastOilRecord: oilRecord,
    };
    const renderer = await render(createElement(MaintenanceCategoryScreen));
    const texts = allTexts(renderer);
    expect(texts).toEqual(
      expect.arrayContaining([
        'Aceite del vehículo',
        'Tipo de aceite',
        '10W40',
        'Intervalo de cambio',
        'Cada 10.000 km',
        'Próximo cambio a los 170.180 km',
        'Historial de aceite',
        '✓ Filtro incluido',
      ]),
    );
    const register = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Registrar cambio');
    expect(register).toBeDefined();
    await act(async () => {
      register?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/new?vehicleId=7&category=oil');
  });

  it('opens the record detail from an oil history row', async () => {
    mockParams = { id: '7', bucket: 'oil' };
    const renderer = await render(createElement(MaintenanceCategoryScreen));
    const row = recordCards(renderer)[0];
    await act(async () => {
      row.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/3');
  });

  it('shows an honest empty state for a category without records', async () => {
    mockParams = { id: '7', bucket: 'brakes' };
    const renderer = await render(createElement(MaintenanceCategoryScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Mantenimiento de frenos');
    expect(recordCards(renderer)).toHaveLength(0);
    // Brakes now has its own category screen with an integrated empty state.
    expect(texts).toContain('Sin registros de frenos');
  });

  it('shows a workshop-done parts record under both Taller and Piezas', async () => {
    const workshopRecord: MaintenanceRecord = {
      ...oilRecord,
      id: 9,
      category: 'parts',
      atWorkshop: true,
      serviceLocation: 'workshop',
      oil: null,
      brakes: null,
      tires: null,
      parts: null,
    };
    mockMaintenanceState = {
      vehicle: seat,
      records: [oilRecord, workshopRecord],
      loading: false,
      error: false,
    };
    mockParams = { id: '7', bucket: 'workshop' };
    const renderer = await render(createElement(MaintenanceCategoryScreen));

    // Taller opens on the flat history; "Por año" is the toggle's other view.
    const texts = allTexts(renderer);
    expect(texts).toContain('Historial');
    expect(texts).toContain('Por año');

    const cards = recordCards(renderer);
    expect(cards).toHaveLength(1);
    expect(cards[0].props.record.id).toBe(9);

    // Buckets are views, not a partition: the same physical row also lists
    // under Piezas — no duplicated record is ever created.
    mockParams = { id: '7', bucket: 'parts' };
    const partsRenderer = await render(createElement(MaintenanceCategoryScreen));
    const partsCards = recordCards(partsRenderer);
    expect(partsCards).toHaveLength(1);
    expect(partsCards[0].props.record.id).toBe(9);
  });

  it('renders the full history for bucket "all"', async () => {
    mockParams = { id: '7', bucket: 'all' };
    const renderer = await render(createElement(MaintenanceCategoryScreen));
    const texts = allTexts(renderer);
    expect(texts).toContain('Historial de mantenimiento');
    expect(recordCards(renderer)).toHaveLength(1);
  });

  it('registers a new record scoped to the vehicle from the CTA', async () => {
    mockParams = { id: '7', bucket: 'oil' };
    const renderer = await render(createElement(MaintenanceCategoryScreen));
    const cta = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .find((n) => n.props?.accessibilityLabel === 'Registrar mantenimiento');
    expect(cta).toBeDefined();
    await act(async () => {
      cta?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/new?vehicleId=7&category=oil');
  });
});
