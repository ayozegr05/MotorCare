import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';

import { BottomNavBar } from '@/components/bottom-nav-bar';
import { initTestI18n } from '@/i18n/test-i18n';

const mockReplace = jest.fn();

jest.mock('expo-router', () => ({
  router: { replace: (...args: unknown[]) => mockReplace(...args) },
}));

beforeAll(async () => {
  await initTestI18n('es');
});

function sectionButtons(renderer: ReturnType<typeof create>) {
  const labels = ['Vehículos', 'Mantenimiento', 'Recordatorios'];
  return labels.map((label) =>
    renderer.root.find(
      (n) =>
        n.props?.accessibilityRole === 'button' &&
        n.props?.accessibilityLabel === label &&
        typeof n.props?.onPress === 'function',
    ),
  );
}

describe('BottomNavBar', () => {
  it('exposes exactly the three approved sections', async () => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(createElement(BottomNavBar, { active: 'vehicles' }));
    });
    const allLabels = renderer.root
      .findAll((n) => n.props?.accessibilityRole === 'button')
      .map((n) => n.props.accessibilityLabel)
      .filter(Boolean);
    expect(new Set(allLabels)).toEqual(new Set(['Vehículos', 'Mantenimiento', 'Recordatorios']));
    expect(sectionButtons(renderer)).toHaveLength(3);
  });

  it('marks the active section as selected and navigates on press', async () => {
    let renderer!: ReturnType<typeof create>;
    await act(async () => {
      renderer = create(createElement(BottomNavBar, { active: 'maintenance' }));
    });
    const [vehicles, maintenance] = sectionButtons(renderer);
    expect(maintenance.props.accessibilityState).toMatchObject({ selected: true });
    expect(vehicles.props.accessibilityState).toMatchObject({ selected: false });

    await act(async () => {
      maintenance.props.onPress();
    });
    expect(mockReplace).toHaveBeenCalledWith('/maintenance');
  });
});
