import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create, type ReactTestInstance, type ReactTestRenderer } from 'react-test-renderer';
import { TextInput } from 'react-native';

import {
  MaintenanceForm,
  type MaintenanceFormProps,
} from '@/features/maintenance/maintenance-form';
import type { MaintenanceFormValues } from '@/features/maintenance/validation';
import type { NewMaintenanceRecord } from '@/features/maintenance/types';
import { initTestI18n } from '@/i18n/test-i18n';

jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: () => null,
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

beforeAll(async () => {
  await initTestI18n('es');
});

interface Rendered {
  renderer: ReactTestRenderer;
  onSubmit: jest.Mock<(record: NewMaintenanceRecord) => void>;
}

async function render(props: Partial<MaintenanceFormProps> = {}): Promise<Rendered> {
  let renderer!: ReactTestRenderer;
  const onSubmit = jest.fn<(record: NewMaintenanceRecord) => void>(() => {});
  await act(async () => {
    renderer = create(
      createElement(MaintenanceForm, {
        vehicleId: 1,
        distanceUnit: 'km',
        submitLabel: 'Guardar',
        onSubmit,
        ...props,
      }),
    );
  });
  return { renderer, onSubmit };
}

function textInput(renderer: ReactTestRenderer, label: string): ReactTestInstance {
  const input = renderer.root
    .findAllByType(TextInput)
    .find((n) => n.props.accessibilityLabel === label);
  if (!input) throw new Error(`No TextInput labelled "${label}"`);
  return input;
}

function typeInto(renderer: ReactTestRenderer, label: string, value: string) {
  act(() => {
    textInput(renderer, label).props.onChangeText(value);
  });
}

/** Finds the Pressable whose subtree renders `text`. */
function pressableWithText(
  renderer: ReactTestRenderer,
  text: string,
): ReactTestInstance | undefined {
  return renderer.root
    .findAll(
      (n) => n.props?.accessibilityRole === 'button' && typeof n.props?.onPress === 'function',
    )
    .find((n) => n.findAll((c) => c.children[0] === text).length > 0);
}

function press(renderer: ReactTestRenderer, text: string) {
  const target = pressableWithText(renderer, text);
  if (!target) throw new Error(`No pressable with text "${text}"`);
  act(() => {
    target.props.onPress();
  });
}

async function submit(renderer: ReactTestRenderer) {
  await act(async () => {
    pressableWithText(renderer, 'Guardar')?.props.onPress();
  });
}

const BASE: Partial<MaintenanceFormValues> = { performedAt: '2026-01-15' };

/** The "Filtro de aceite incluido" checkbox row. */
function filterCheckbox(renderer: ReactTestRenderer): ReactTestInstance {
  const box = renderer.root
    .findAll((n) => n.props?.accessibilityRole === 'checkbox')
    .find((n) => n.findAll((c) => c.children[0] === 'Filtro de aceite incluido').length > 0);
  if (!box) throw new Error('No filter checkbox rendered');
  return box;
}

describe('MaintenanceForm oilFilter checkbox', () => {
  it('creates with the box unchecked → oilFilterIncluded false, never "yes"', async () => {
    const { renderer, onSubmit } = await render({ initial: BASE });
    expect(filterCheckbox(renderer).props.accessibilityState.checked).toBe(false);
    await submit(renderer);
    const oil = onSubmit.mock.calls[0][0].oil;
    expect(oil?.oilFilterIncluded).toBe(false);
    expect(oil?.oilFilter).toBeNull();
  });

  it('creates with the box checked → oilFilterIncluded true', async () => {
    const { renderer, onSubmit } = await render({ initial: BASE });
    act(() => {
      filterCheckbox(renderer).props.onPress();
    });
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].oil?.oilFilterIncluded).toBe(true);
  });

  it('preloads a stored true as checked', async () => {
    const { renderer, onSubmit } = await render({
      initial: { ...BASE, oilFilterIncluded: true },
    });
    expect(filterCheckbox(renderer).props.accessibilityState.checked).toBe(true);
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].oil?.oilFilterIncluded).toBe(true);
  });

  it('preloads a legacy text record with the box checked and keeps the text verbatim', async () => {
    const { renderer, onSubmit } = await render({
      // maintenanceRecordToFormValues maps legacy text → checked.
      initial: { ...BASE, oilFilter: 'Bosch P7157', oilFilterIncluded: true },
    });
    expect(filterCheckbox(renderer).props.accessibilityState.checked).toBe(true);
    await submit(renderer);
    const oil = onSubmit.mock.calls[0][0].oil;
    expect(oil?.oilFilterIncluded).toBe(true);
    expect(oil?.oilFilter).toBe('Bosch P7157');
  });

  it('unchecking on edit keeps the legacy text but stores an explicit false', async () => {
    const { renderer, onSubmit } = await render({
      initial: { ...BASE, oilFilter: 'Bosch P7157', oilFilterIncluded: true },
    });
    act(() => {
      filterCheckbox(renderer).props.onPress();
    });
    await submit(renderer);
    const oil = onSubmit.mock.calls[0][0].oil;
    expect(oil?.oilFilterIncluded).toBe(false);
    expect(oil?.oilFilter).toBe('Bosch P7157');
  });

  it('offers no filter text input — references live in parts records', async () => {
    const { renderer } = await render({ initial: BASE });
    expect(
      renderer.root
        .findAllByType(TextInput)
        .some((n) => n.props.accessibilityLabel === 'Filtro de aceite'),
    ).toBe(false);
  });
});

describe('MaintenanceForm atWorkshop tri-state', () => {
  const partsBase: Partial<MaintenanceFormValues> = { ...BASE, category: 'parts' };

  it('defaults to "Sin indicar" on create and persists null', async () => {
    const { renderer, onSubmit } = await render({ initial: partsBase });
    const unset = pressableWithText(renderer, 'Sin indicar');
    expect(unset?.props.accessibilityState?.selected).toBe(true);
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].atWorkshop).toBeNull();
  });

  it('persists true after picking "En taller"', async () => {
    const { renderer, onSubmit } = await render({ initial: partsBase });
    press(renderer, 'En taller');
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].atWorkshop).toBe(true);
  });

  it('persists false after picking "Por cuenta propia"', async () => {
    const { renderer, onSubmit } = await render({ initial: partsBase });
    press(renderer, 'Por cuenta propia');
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].atWorkshop).toBe(false);
  });

  it('keeps a stored NULL when other fields change without touching the choice', async () => {
    const { renderer, onSubmit } = await render({
      initial: { ...partsBase, atWorkshop: null },
    });
    typeInto(renderer, 'Coste', '42');
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].atWorkshop).toBeNull();
  });

  it('keeps a stored false when other fields change without touching the choice', async () => {
    const { renderer, onSubmit } = await render({
      initial: { ...partsBase, atWorkshop: false },
    });
    typeInto(renderer, 'Coste', '42');
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].atWorkshop).toBe(false);
  });
});

describe('MaintenanceForm legacy "other" records', () => {
  it('offers and keeps "other" when editing a legacy record', async () => {
    const { renderer, onSubmit } = await render({
      initial: { ...BASE, category: 'other' },
    });
    // The legacy category stays selectable — saving does not recategorize.
    const other = pressableWithText(renderer, 'Otro');
    expect(other?.props.accessibilityState?.selected).toBe(true);
    typeInto(renderer, 'Coste', '30');
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].category).toBe('other');
  });

  it('never offers "other" for a new record', async () => {
    const { renderer } = await render({ initial: BASE });
    expect(pressableWithText(renderer, 'Otro')).toBeUndefined();
  });
});

describe('MaintenanceForm legacy "inspection" records', () => {
  it('keeps "inspection" selectable when editing a legacy record', async () => {
    const { renderer, onSubmit } = await render({
      initial: { ...BASE, category: 'inspection' },
    });
    const inspection = pressableWithText(renderer, 'Inspección');
    expect(inspection?.props.accessibilityState?.selected).toBe(true);
    typeInto(renderer, 'Coste', '30');
    await submit(renderer);
    expect(onSubmit.mock.calls[0][0].category).toBe('inspection');
  });

  it('never offers "Inspección" for a new record', async () => {
    const { renderer } = await render({ initial: BASE });
    expect(pressableWithText(renderer, 'Inspección')).toBeUndefined();
  });
});
