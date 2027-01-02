import { beforeAll, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';
import { ScrollView } from 'react-native';

import VehicleDetailScreen from '@/app/vehicle/[id]';
import EditVehicleScreen from '@/app/vehicle/[id]/edit';
import NewVehicleScreen from '@/app/vehicle/new';
import type { MaintenanceRecord, OilDetails } from '@/features/maintenance/types';
import type { Vehicle } from '@/features/vehicles/types';
import { initTestI18n } from '@/i18n/test-i18n';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockDismissAll = jest.fn();
const mockSetActive = jest.fn();
const mockRefresh = jest.fn();

jest.mock('expo-router', () => ({
  Stack: { Screen: () => null },
  router: {
    push: (...args: unknown[]) => mockPush(...args),
    back: () => mockBack(),
    dismissAll: () => mockDismissAll(),
    replace: jest.fn(),
  },
  useLocalSearchParams: () => ({ id: '7' }),
  useFocusEffect: jest.fn(),
}));

jest.mock('react-native-safe-area-context', () => ({
  SafeAreaView: ({ children }: { children: React.ReactNode }) => children,
}));

const vehicle: Vehicle = {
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

const oilRecord: MaintenanceRecord = {
  id: 3,
  vehicleId: 7,
  category: 'oil',
  oil: { oilType: '5W-30', oilFilter: 'yes', oilFilterIncluded: null, liters: null },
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

let isActive = true;
let mockVisibleRecords: MaintenanceRecord[] = [];

/** Records every runSync so tests can assert which writes the screen issued. */
const mockDbCalls: { sql: string; params?: unknown[] }[] = [];
const mockDb = {
  runSync: (sql: string, params?: unknown[]) => {
    mockDbCalls.push({ sql, params });
    return { lastInsertRowId: 7 };
  },
  getAllSync: () => [],
  getFirstSync: () => null,
  withTransactionSync: (task: () => void) => task(),
};
const mockCreateVehicle = jest.fn((..._args: unknown[]) => vehicle);

jest.mock('@/features/vehicles/use-vehicles', () => ({
  useVehicle: () => ({
    vehicle,
    isActive,
    loading: false,
    error: false,
    actionError: false,
    refresh: mockRefresh,
    setActive: mockSetActive,
  }),
}));

jest.mock('@/features/maintenance/use-maintenance', () => ({
  useOilMaintenance: () => ({
    config: {
      vehicleId: 7,
      oilType: '10W-40',
      oilChangeKm: 15000,
      oilChangeDays: 365,
      levelCheckKm: 5000,
      levelCheckDays: 90,
    },
    lastOilRecord: oilRecord,
    loading: false,
    error: false,
    refresh: jest.fn(),
  }),
  useVehicleRecords: () => ({
    records: mockVisibleRecords,
    loading: false,
    error: false,
    refresh: jest.fn(),
  }),
}));

jest.mock('@/db/database', () => ({ getDatabase: jest.fn(() => mockDb) }));
const mockArchiveVehicle = jest.fn();
jest.mock('@/features/vehicles/repository', () => ({
  archiveVehicle: (...args: unknown[]) => mockArchiveVehicle(...args),
  updateVehicle: jest.fn(),
  createVehicle: (...args: unknown[]) => mockCreateVehicle(...args),
  getVehicleById: jest.fn(() => null),
}));
jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
}));

beforeAll(async () => {
  await initTestI18n('es');
});

beforeEach(() => {
  mockPush.mockClear();
  mockBack.mockClear();
  mockDismissAll.mockClear();
  mockCreateVehicle.mockClear();
  mockArchiveVehicle.mockClear();
  mockDbCalls.length = 0;
  mockVisibleRecords = [oilRecord];
});

async function render(element: React.ReactElement) {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(element);
  });
  return renderer;
}

function isButton(n: { props?: Record<string, unknown> }) {
  return n.props?.accessibilityRole === 'button' && typeof n.props?.onPress === 'function';
}

function pressableByLabel(renderer: ReactTestRenderer, label: string) {
  return renderer.root.findAll(isButton).find((n) => n.props?.accessibilityLabel === label);
}

function pressableWithText(renderer: ReactTestRenderer, text: string) {
  return renderer.root
    .findAll(isButton)
    .find((p) => p.findAll((c) => c.children?.[0] === text).length > 0);
}

function textInputs(renderer: ReactTestRenderer) {
  return renderer.root.findAll((n) => typeof n.props?.onChangeText === 'function');
}

describe('VehicleDetailScreen', () => {
  it('renders an informative view with no editing inputs', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    expect(textInputs(renderer)).toHaveLength(0);
  });

  it('navigates to the edit screen from the header pencil', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const pencil = pressableByLabel(renderer, 'Editar');
    expect(pencil).toBeDefined();
    await act(async () => {
      pencil?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/vehicle/7/edit');
  });

  it('offers the functional "Registrar cambio" action for the active vehicle', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const button = pressableByLabel(renderer, 'Registrar cambio');
    expect(button).toBeDefined();
    await act(async () => {
      button?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/new?vehicleId=7');
  });

  it('opens this vehicle\'s contextual maintenance from "Ver historial"', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const history = pressableWithText(renderer, 'Ver historial');
    expect(history).toBeDefined();
    await act(async () => {
      history?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/vehicle/7');
  });

  it('opens the record detail from the row — edit/delete live in the detail', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const open = pressableByLabel(renderer, 'Abrir registro');
    expect(open).toBeDefined();
    // No per-row actions on the card: the record detail owns edit and delete.
    expect(pressableByLabel(renderer, 'Editar registro')).toBeUndefined();
    expect(pressableByLabel(renderer, 'Eliminar registro')).toBeUndefined();
    await act(async () => {
      open?.props.onPress();
    });
    expect(mockPush).toHaveBeenCalledWith('/maintenance/3');
  });

  it('shows every maintenance category as a scrollable tab', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('Aceite');
    expect(texts).toContain('Frenos');
    expect(texts).toContain('Neumáticos');
    // Exactly the five approved tabs — Piezas plus Taller for workshop-done
    // parts. Legacy inspection gets no tab (it stays in "Todas"/detail/edit).
    expect(texts).toContain('Otras piezas');
    expect(texts).toContain('Taller');
    expect(texts).not.toContain('Inspección');
    expect(texts).not.toContain('Otro');
  });

  it('renders the five tabs fully labelled with icon + text (no cut labels)', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    for (const label of ['Aceite', 'Frenos', 'Neumáticos', 'Otras piezas', 'Taller']) {
      const tab = pressableWithText(renderer, label);
      expect(tab).toBeDefined();
      // Icon next to the text: the AppIcon inside the tab renders an Image.
      expect(tab?.findAll((n) => typeof n.props?.source !== 'undefined').length).toBeGreaterThan(0);
    }
  });

  function horizontalTabs(renderer: ReactTestRenderer) {
    return renderer.root.findAllByType(ScrollView).find((n) => n.props.horizontal);
  }

  it('shows the edge fade + chevron only while categories are hidden', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    // Before layout the overflow is unknown → no chevron, no cut labels.
    expect(pressableByLabel(renderer, 'Más categorías')).toBeUndefined();
    const tabs = horizontalTabs(renderer);
    await act(async () => {
      tabs?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 40 } } });
      tabs?.props.onContentSizeChange(560, 40);
    });
    const chevron = pressableByLabel(renderer, 'Más categorías');
    expect(chevron).toBeDefined();
    // The chevron scrolls the row forward.
    const scrollTo = jest.spyOn(
      tabs?.instance as unknown as { scrollTo: (opts: object) => void },
      'scrollTo',
    );
    await act(async () => {
      chevron?.props.onPress();
    });
    expect(scrollTo).toHaveBeenCalledWith({ x: 320 * 0.75, animated: true });
    // Reaching the end hides the chevron again.
    await act(async () => {
      tabs?.props.onScroll({ nativeEvent: { contentOffset: { x: 240, y: 0 } } });
    });
    expect(pressableByLabel(renderer, 'Más categorías')).toBeUndefined();
  });

  it('mirrors a left fade + chevron once the row is scrolled', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const tabs = horizontalTabs(renderer);
    await act(async () => {
      tabs?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 40 } } });
      tabs?.props.onContentSizeChange(560, 40);
    });
    // At scroll position 0 nothing is hidden on the left.
    expect(pressableByLabel(renderer, 'Categorías anteriores')).toBeUndefined();
    await act(async () => {
      tabs?.props.onScroll({ nativeEvent: { contentOffset: { x: 120, y: 0 } } });
    });
    const back = pressableByLabel(renderer, 'Categorías anteriores');
    expect(back).toBeDefined();
    const scrollTo = jest.spyOn(
      tabs?.instance as unknown as { scrollTo: (opts: object) => void },
      'scrollTo',
    );
    await act(async () => {
      back?.props.onPress();
    });
    // Scrolls backwards (clamped at 0) — never triggers a right-edge scroll.
    expect(scrollTo).toHaveBeenCalledWith({ x: Math.max(0, 120 - 320 * 0.75), animated: true });
    // Back at the start, the left chevron disappears again.
    await act(async () => {
      tabs?.props.onScroll({ nativeEvent: { contentOffset: { x: 0, y: 0 } } });
    });
    expect(pressableByLabel(renderer, 'Categorías anteriores')).toBeUndefined();
  });

  it('scrolls a selected tab fully into view', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const tabs = horizontalTabs(renderer);
    await act(async () => {
      tabs?.props.onLayout({ nativeEvent: { layout: { x: 0, y: 0, width: 320, height: 40 } } });
      tabs?.props.onContentSizeChange(560, 40);
    });
    const taller = pressableWithText(renderer, 'Taller');
    await act(async () => {
      taller?.props.onLayout({ nativeEvent: { layout: { x: 500, y: 0, width: 90, height: 40 } } });
    });
    const scrollTo = jest.spyOn(
      tabs?.instance as unknown as { scrollTo: (opts: object) => void },
      'scrollTo',
    );
    await act(async () => {
      taller?.props.onPress();
    });
    // Tab ends at x=590 past the 320-wide viewport → scrolled into view.
    expect(scrollTo).toHaveBeenCalled();
    expect((scrollTo.mock.calls[0][0] as { x: number }).x).toBeGreaterThan(0);
    // And the tab becomes the selected category.
    expect(taller?.props.accessibilityState).toEqual({ selected: true });
  });

  it('renders the featured "Próximo mantenimiento" card from the mockup', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('Próximo mantenimiento');
    expect(texts).toContain('Cambio de aceite');
    // config.oilChangeKm = 15000, last record at 160.180 km → target 175.180
    // km. The card shows the absolute target, not a live "km remaining".
    expect(texts).toContain('A los 175.180 km');
    expect(texts).toContain('Cambio: cada 15.000 km');
  });

  it('shows the oil-filter row only when the oil record includes a filter', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    // Fixture oil record has oilFilter = 'yes' → companion row per the mockup.
    expect(texts).toContain('Filtro de aceite');
    expect(texts).toContain('✓ Incluido en el cambio');
  });

  it.each<[Partial<OilDetails>, boolean, string]>([
    [{ oilFilterIncluded: true }, true, 'flag true'],
    [{ oilFilter: 'Bosch P7157', oilFilterIncluded: null }, true, 'legacy text'],
    [{ oilFilterIncluded: false }, false, 'explicit false'],
    [{ oilFilter: 'Bosch P7157', oilFilterIncluded: false }, false, 'false beats legacy text'],
    [{ oilFilterIncluded: null }, false, 'null without text'],
  ])('shows the filter badge per the %s rule', async (oilPatch, shown) => {
    mockVisibleRecords = [
      {
        ...oilRecord,
        oil: { oilType: null, oilFilter: null, oilFilterIncluded: null, liters: null, ...oilPatch },
        brakes: null,
        tires: null,
        parts: null,
      },
    ];
    const renderer = await render(createElement(VehicleDetailScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    if (shown) {
      expect(texts).toContain('✓ Incluido en el cambio');
    } else {
      expect(texts).not.toContain('✓ Incluido en el cambio');
    }
  });

  it('marks documents and expirations as coming soon, not as fake controls', async () => {
    const renderer = await render(createElement(VehicleDetailScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('ITV');
    expect(texts).toContain('Seguro');
    expect(texts).toContain('Impuesto de circulación');
    expect(texts.filter((t) => t === 'Próximamente').length).toBeGreaterThanOrEqual(3);
  });
});

describe('EditVehicleScreen', () => {
  it('renders the shared header under the "Editar vehículo" title', async () => {
    const renderer = await render(createElement(EditVehicleScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('Editar vehículo');
    expect(pressableByLabel(renderer, 'Atrás')).toBeDefined();
  });

  it('shows odometer, unit and the three oil interval fields', async () => {
    const renderer = await render(createElement(EditVehicleScreen));
    const inputs = textInputs(renderer);
    const labels = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(labels).toContain('Kilómetros del vehículo');
    expect(labels).toContain('Cambio de aceite cada (Kilómetros)');
    expect(labels).toContain('Cambio de aceite cada:');
    expect(labels).toContain('Revisión de nivel cada:');
    expect(labels).not.toContain('Revisión de nivel cada (Kilómetros)');
    expect(inputs.length).toBeGreaterThanOrEqual(4);
  });

  it('renders the approved fuel icon on the Combustible field', async () => {
    const renderer = await render(createElement(EditVehicleScreen));
    const fuelIcons = renderer.root.findAll(
      (n) =>
        typeof n.props?.source?.testUri === 'string' &&
        n.props.source.testUri.endsWith('fuel-bold.png'),
    );
    expect(fuelIcons.length).toBeGreaterThanOrEqual(1);
  });

  it('prefills the persisted interval config and exposes delete as secondary', async () => {
    const renderer = await render(createElement(EditVehicleScreen));
    const inputs = textInputs(renderer);
    const values = inputs.map((i) => i.props.value);
    expect(values).toContain('15.000'); // grouped on blur, es locale
    expect(values).toContain('365'); // 365 días → shown as days (not whole months)
    expect(values).toContain('3'); // 90 días → 3 meses
    expect(values).not.toContain('5000'); // level-check km is no longer offered
    const deleteButton = pressableWithText(renderer, 'Eliminar vehículo');
    expect(deleteButton).toBeDefined();
  });

  it('confirms deletion through the styled dialog before archiving', async () => {
    const renderer = await render(createElement(EditVehicleScreen));
    const texts = () =>
      renderer.root.findAll((n) => typeof n.children[0] === 'string').map((n) => n.children[0]);
    // Nothing is deleted until the dialog's destructive button is pressed.
    expect(texts()).not.toContain('¿Eliminar vehículo?');
    const open = pressableWithText(renderer, 'Eliminar vehículo');
    await act(async () => {
      open?.props.onPress();
    });
    expect(texts()).toContain('¿Eliminar vehículo?');
    const confirm = pressableWithText(renderer, 'Eliminar');
    await act(async () => {
      confirm?.props.onPress();
    });
    expect(mockArchiveVehicle).toHaveBeenCalledWith(expect.anything(), 7);
    // Deleting must land in the garage — a bare back() would resurface the
    // vehicle detail showing the just-deleted (archived) ghost.
    expect(mockDismissAll).toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('cancel keeps the vehicle — dialog closes without archiving', async () => {
    const renderer = await render(createElement(EditVehicleScreen));
    const open = pressableWithText(renderer, 'Eliminar vehículo');
    await act(async () => {
      open?.props.onPress();
    });
    const cancel = pressableWithText(renderer, 'Cancelar');
    await act(async () => {
      cancel?.props.onPress();
    });
    expect(mockArchiveVehicle).not.toHaveBeenCalled();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('does not rewrite intervals when the section was never edited', async () => {
    const intervals = jest.requireActual<typeof import('@/features/maintenance/oil-intervals')>(
      '@/features/maintenance/oil-intervals',
    );
    const saveSpy = jest.spyOn(intervals, 'saveOilMaintenanceConfig');
    const renderer = await render(createElement(EditVehicleScreen));
    const save = pressableWithText(renderer, 'Guardar');
    await act(async () => {
      save?.props.onPress();
    });
    // Months↔days is an approximation — untouched config must not drift.
    expect(saveSpy).not.toHaveBeenCalled();
    saveSpy.mockRestore();
  });

  it('saves intervals as months→days after editing an oil field', async () => {
    const intervals = jest.requireActual<typeof import('@/features/maintenance/oil-intervals')>(
      '@/features/maintenance/oil-intervals',
    );
    const saveSpy = jest.spyOn(intervals, 'saveOilMaintenanceConfig');
    const renderer = await render(createElement(EditVehicleScreen));
    // The level-check field loads in months mode (90 d → "3").
    const monthsInput = textInputs(renderer).find(
      (i) => i.props.accessibilityLabel === 'Revisión de nivel cada:',
    );
    await act(async () => {
      monthsInput?.props.onChangeText('6');
    });
    const save = pressableWithText(renderer, 'Guardar');
    await act(async () => {
      save?.props.onPress();
    });
    expect(saveSpy).toHaveBeenCalledTimes(1);
    const [, savedId, savedConfig] = saveSpy.mock.calls[0];
    expect(savedId).toBe(7);
    expect(savedConfig).toEqual(expect.objectContaining({ levelCheckDays: 180 }));
    saveSpy.mockRestore();
  });
});

describe('NewVehicleScreen', () => {
  async function fillRequiredVehicleFields(renderer: ReactTestRenderer) {
    await act(async () => {
      for (const [label, value] of [
        ['Marca', 'Seat'],
        ['Modelo', 'Ibiza'],
        ['Año', '1996'],
        ['Motor', '1.4'],
        ['Kilómetros del vehículo', '50000'],
      ]) {
        const input = textInputs(renderer).find((i) => i.props.accessibilityLabel === label);
        input?.props.onChangeText(value);
      }
    });
  }

  async function setOilField(renderer: ReactTestRenderer, label: string, value: string) {
    await act(async () => {
      const input = textInputs(renderer).find((i) => i.props.accessibilityLabel === label);
      input?.props.onChangeText(value);
    });
  }

  it('shares the edit header pattern under the "Nuevo vehículo" title', async () => {
    const renderer = await render(createElement(NewVehicleScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('Nuevo vehículo');
    expect(pressableByLabel(renderer, 'Atrás')).toBeDefined();
  });

  it('shows the oil section empty — SAE field present, no history chips', async () => {
    const renderer = await render(createElement(NewVehicleScreen));
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('Mantenimiento de aceite');
    expect(texts).toContain('Cambio de aceite cada (Kilómetros)');
    expect(texts).toContain('Cambio de aceite cada:');
    expect(texts).toContain('Revisión de nivel cada:');
    const inputs = textInputs(renderer);
    const oilType = inputs.find(
      (i) => i.props.accessibilityLabel === 'Tipo / viscosidad del aceite',
    );
    expect(oilType?.props.value).toBe('');
    const changeTime = inputs.find((i) => i.props.accessibilityLabel === 'Cambio de aceite cada:');
    expect(changeTime?.props.value).toBe('');
    // A vehicle that does not exist yet has no history → no used-oil chips.
    expect(pressableWithText(renderer, '10W-40')).toBeUndefined();
    expect(pressableWithText(renderer, '5W-30')).toBeUndefined();
    // The delete action belongs to the edit screen only.
    expect(pressableWithText(renderer, 'Eliminar vehículo')).toBeUndefined();
  });

  it('creates no oil config row when the section is left empty', async () => {
    const renderer = await render(createElement(NewVehicleScreen));
    await fillRequiredVehicleFields(renderer);
    const save = pressableWithText(renderer, 'Guardar');
    await act(async () => {
      save?.props.onPress();
    });
    expect(mockCreateVehicle).toHaveBeenCalledTimes(1);
    expect(mockDbCalls.filter((call) => call.sql.includes('vehicle_oil_maintenance'))).toHaveLength(
      0,
    );
    expect(mockBack).toHaveBeenCalled();
  });

  it('persists the oil config in the same create flow when intervals are set', async () => {
    const renderer = await render(createElement(NewVehicleScreen));
    await fillRequiredVehicleFields(renderer);
    await setOilField(renderer, 'Tipo / viscosidad del aceite', '10W-40');
    await setOilField(renderer, 'Cambio de aceite cada (Kilómetros)', '10000');
    await setOilField(renderer, 'Cambio de aceite cada:', '6');
    const save = pressableWithText(renderer, 'Guardar');
    await act(async () => {
      save?.props.onPress();
    });
    expect(mockCreateVehicle).toHaveBeenCalledTimes(1);
    const configWrite = mockDbCalls.find((call) => call.sql.includes('vehicle_oil_maintenance'));
    // [vehicleId, oilType, oilChangeKm, oilChangeDays, levelCheckKm,
    //  levelCheckDays, updatedAt] — 6 months persist as 180 days.
    expect(configWrite?.params).toEqual([7, '10W-40', 10000, 180, null, null, expect.any(String)]);
    expect(mockBack).toHaveBeenCalled();
  });

  it('blocks creation when an interval is not a positive integer', async () => {
    const renderer = await render(createElement(NewVehicleScreen));
    await fillRequiredVehicleFields(renderer);
    await setOilField(renderer, 'Cambio de aceite cada:', '6.5');
    const save = pressableWithText(renderer, 'Guardar');
    await act(async () => {
      save?.props.onPress();
    });
    expect(mockCreateVehicle).not.toHaveBeenCalled();
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('Introduce un número entero positivo o déjalo vacío');
    expect(mockBack).not.toHaveBeenCalled();
  });
});
