import { beforeAll, describe, expect, it, jest } from '@jest/globals';
import { Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ReminderNoticeModal } from '@/features/reminders/reminder-components';
import type { ReminderEntry } from '@/features/reminders/types';
import { initTestI18n } from '@/i18n/test-i18n';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/** The same sheet opens from every row; its content adapts to the state. */

function entry(overrides: Partial<ReminderEntry>): ReminderEntry {
  return {
    key: 'oil',
    kind: 'oil',
    vehicleId: 7,
    status: 'upcoming',
    baselineMissing: false,
    ...overrides,
  };
}

const overdueOil = entry({
  status: 'overdue',
  overdueDays: 12,
  overdueElapsed: { years: 0, months: 0, days: 12 },
  nextDue: '2026-05-20',
  intervalDays: 180,
  lastDoneAt: '2025-12-26',
  lastDoneKm: 195000,
  lastRecordId: 42,
});

const upcomingLevel = entry({
  key: 'levelCheck',
  kind: 'levelCheck',
  nextDue: '2027-02-14',
  intervalDays: 30,
});

const manualBelt = entry({
  key: 'manual-3',
  kind: 'manual',
  manualId: 3,
  customTitle: 'Correa de distribución',
  nextDue: '2027-03-20',
  cadenceValue: 5,
  cadenceUnit: 'years',
  lastDoneAt: '2022-03-20',
  lastDoneKm: 198000,
});

beforeAll(async () => {
  await initTestI18n('es');
});

async function renderSheet(
  reminder: ReminderEntry,
): Promise<{ renderer: ReactTestRenderer; texts: string[] }> {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ReminderNoticeModal
        reminder={reminder}
        vehicleName="Seat Ibiza"
        language="es"
        distanceUnit="km"
        onOpenRecord={jest.fn()}
        onEdit={jest.fn()}
        onRegister={jest.fn()}
        onPostpone={jest.fn()}
        onClose={jest.fn()}
      />,
    );
  });
  const texts = renderer.root
    .findAllByType(Text)
    .map((node) => [node.props.children].flat().join(''));
  return { renderer, texts };
}

describe('ReminderNoticeModal', () => {
  it('overdue: red overdue pill with elapsed days, register and edit', async () => {
    const { texts } = await renderSheet(overdueOil);
    expect(texts).toContain('Vencido · hace 12 días');
    expect(texts).toContain('Registrar mantenimiento');
    expect(texts).toContain('Posponer');
    expect(texts).toContain('Editar recordatorio');
  });

  it('overdue without a date target reads plain "Vencido"', async () => {
    const { texts } = await renderSheet(
      entry({ ...overdueOil, overdueDays: undefined, overdueElapsed: undefined }),
    );
    expect(texts).toContain('Vencido');
  });

  it('upcoming: due-date pill, register and edit', async () => {
    const { texts } = await renderSheet(upcomingLevel);
    expect(texts).toContain('Próximo · 14 feb 2027');
    expect(texts).toContain('Registrar mantenimiento');
    expect(texts).toContain('Editar recordatorio');
  });

  it('manual entry shows the user-entered baseline without record link', async () => {
    const { texts } = await renderSheet(manualBelt);
    expect(texts).toContain('Último mantenimiento');
    expect(texts).toContain('20 mar 2022');
  });

  it('missing baseline shows the honest no-records pill', async () => {
    const { texts } = await renderSheet(
      entry({ ...upcomingLevel, baselineMissing: true, nextDue: undefined }),
    );
    expect(texts).toContain('Sin registros previos');
  });

  it('km-only targets show the distance in the upcoming pill', async () => {
    const { texts } = await renderSheet(
      entry({ ...upcomingLevel, nextDue: undefined, nextDueKm: 210000 }),
    );
    expect(texts.some((text) => text.includes('210.000'))).toBe(true);
  });
});
