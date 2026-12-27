import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { DateField, isIsoDateShape, isoToLocalDate, localDateToIso } from '@/components/date-field';
import { initTestI18n } from '@/i18n/test-i18n';

// The native picker is replaced by a probe component that exposes the props
// the field passed in, so tests can drive set/dismiss events directly.
const mockPickerSpy = jest.fn();
jest.mock('@react-native-community/datetimepicker', () => ({
  __esModule: true,
  default: (props: unknown) => {
    mockPickerSpy(props);
    return null;
  },
}));

beforeAll(async () => {
  await initTestI18n('es');
});

async function render(value: string, onChange = jest.fn()) {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(createElement(DateField, { label: 'Fecha', value, onChange }));
  });
  return { renderer, onChange };
}

function pressableByLabel(renderer: ReactTestRenderer, label: string) {
  return renderer.root.find(
    (n) =>
      n.props?.accessibilityRole === 'button' &&
      n.props?.accessibilityLabel === label &&
      typeof n.props?.onPress === 'function',
  );
}

function textInputs(renderer: ReactTestRenderer) {
  return renderer.root.findAll((n) => typeof n.props?.onChangeText === 'function');
}

describe('date helpers', () => {
  it('converts a picked calendar day to YYYY-MM-DD without timezone shift', () => {
    // Local components — no UTC reinterpretation of the picked day.
    expect(localDateToIso(new Date(2025, 11, 20))).toBe('2025-12-20');
    expect(localDateToIso(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('parses the stored value into local calendar components', () => {
    const date = isoToLocalDate('2025-12-20');
    expect(date?.getFullYear()).toBe(2025);
    expect(date?.getMonth()).toBe(11);
    expect(date?.getDate()).toBe(20);
    expect(isoToLocalDate('not-a-date')).toBeNull();
  });

  it('accepts only the YYYY-MM-DD shape', () => {
    expect(isIsoDateShape('2025-12-20')).toBe(true);
    expect(isIsoDateShape('20/12/2025')).toBe(false);
    expect(isIsoDateShape('2025-1-5')).toBe(false);
    expect(isIsoDateShape('')).toBe(false);
  });
});

describe('DateField', () => {
  it('shows the localized date instead of raw YYYY-MM-DD', async () => {
    const { renderer } = await render('2025-12-20');
    const texts = renderer.root
      .findAll((n) => typeof n.children[0] === 'string')
      .map((n) => n.children[0]);
    expect(texts).toContain('20 dic 2025');
    expect(texts).not.toContain('2025-12-20');
  });

  it('opens the native picker on press and returns YYYY-MM-DD on set', async () => {
    const { renderer, onChange } = await render('');
    const selector = pressableByLabel(renderer, 'Abrir calendario');
    await act(async () => {
      selector?.props.onPress();
    });
    expect(mockPickerSpy).toHaveBeenCalled();
    const props = mockPickerSpy.mock.calls.at(-1)?.[0] as {
      mode: string;
      onChange: (event: unknown, date?: Date) => void;
    };
    expect(props.mode).toBe('date');

    await act(async () => {
      props.onChange({ type: 'set' }, new Date(2025, 11, 20));
    });
    expect(onChange).toHaveBeenCalledWith('2025-12-20');
  });

  it('keeps the previous value when the picker is cancelled', async () => {
    const { renderer, onChange } = await render('2025-12-20');
    const selector = pressableByLabel(renderer, 'Abrir calendario');
    await act(async () => {
      selector?.props.onPress();
    });
    const props = mockPickerSpy.mock.calls.at(-1)?.[0] as {
      onChange: (event: unknown, date?: Date) => void;
    };
    await act(async () => {
      props.onChange({ type: 'dismissed' });
    });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('switches to manual entry and keeps the YYYY-MM-DD value', async () => {
    const { renderer } = await render('2025-12-20');
    expect(textInputs(renderer)).toHaveLength(0);
    const manual = pressableByLabel(renderer, 'Introducir fecha manualmente (AAAA-MM-DD)');
    await act(async () => {
      manual?.props.onPress();
    });
    const inputs = textInputs(renderer);
    expect(inputs.length).toBeGreaterThanOrEqual(1);
    expect(inputs.some((i) => i.props.value === '2025-12-20')).toBe(true);
  });
});
