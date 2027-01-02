import { afterEach, beforeEach, describe, expect, it, jest } from '@jest/globals';
import { Animated, StyleSheet, Text } from 'react-native';
import { act, create, type ReactTestRenderer } from 'react-test-renderer';

import { ReminderSheet } from '@/features/reminders/reminder-components';

jest.mock('@react-native-async-storage/async-storage', () =>
  jest.requireActual('@react-native-async-storage/async-storage/jest/async-storage-mock'),
);

/**
 * Drag-to-dismiss contract of the shared bottom-sheet chrome, driven through
 * the sheet's own responder props with synthetic touches.
 */

beforeEach(() => {
  jest.useFakeTimers();
});

afterEach(() => {
  jest.useRealTimers();
});

type Handler = (e: { nativeEvent: { pageX: number; pageY: number; timestamp: number } }) => unknown;

function sheetView(renderer: ReactTestRenderer) {
  return renderer.root.findByType(Animated.View);
}

function sheetOffset(renderer: ReactTestRenderer): number {
  const style = StyleSheet.flatten(sheetView(renderer).props.style) as {
    transform: { translateY: unknown }[];
  };
  const value = style.transform[0].translateY;
  return typeof value === 'number' ? value : (value as { __getValue(): number }).__getValue();
}

const touch = (pageY: number, timestamp: number) => ({
  nativeEvent: { pageX: 0, pageY, timestamp },
});

/** Touch down at y=100/t=0, move through `path` ([y, t] pairs), optionally release. */
function drag(renderer: ReactTestRenderer, path: [number, number][], release = true) {
  const props = sheetView(renderer).props as Record<string, Handler>;
  act(() => {
    props.onStartShouldSetResponderCapture(touch(100, 0));
  });
  for (const [y, t] of path) {
    act(() => {
      props.onResponderMove(touch(y, t));
    });
  }
  if (release) {
    act(() => {
      props.onResponderRelease(touch(path.at(-1)![0], path.at(-1)![1]));
    });
    act(() => {
      jest.runAllTimers();
    });
  }
}

async function renderSheet(visible: boolean, onClose: () => void) {
  let renderer!: ReactTestRenderer;
  await act(async () => {
    renderer = create(
      <ReminderSheet visible={visible} onClose={onClose}>
        <Text>body</Text>
      </ReminderSheet>,
    );
  });
  return renderer;
}

describe('ReminderSheet drag-to-dismiss', () => {
  it('only claims vertical downward drags, never taps', async () => {
    const renderer = await renderSheet(true, jest.fn());
    const props = sheetView(renderer).props as Record<string, Handler>;
    act(() => {
      expect(props.onStartShouldSetResponderCapture(touch(100, 0))).toBe(false);
    });
    expect(props.onMoveShouldSetResponder(touch(103, 10))).toBe(false);
    expect(props.onMoveShouldSetResponder(touch(80, 10))).toBe(false);
    expect(props.onMoveShouldSetResponder(touch(120, 10))).toBe(true);
  });

  it('follows the finger both ways and never goes above its resting position', async () => {
    const renderer = await renderSheet(true, jest.fn());
    drag(renderer, [[160, 100]], false);
    expect(sheetOffset(renderer)).toBe(60);
    drag(renderer, [[70, 200]], false);
    expect(sheetOffset(renderer)).toBe(0);
  });

  it('springs back and stays open on a short, slow drag', async () => {
    const onClose = jest.fn();
    const renderer = await renderSheet(true, onClose);
    drag(renderer, [
      [120, 200],
      [140, 400],
    ]);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheetOffset(renderer)).toBe(0);
  });

  it('stays open when dragged down and back up before releasing', async () => {
    const onClose = jest.fn();
    const renderer = await renderSheet(true, onClose);
    drag(renderer, [
      [250, 300],
      [180, 600],
      [110, 900],
    ]);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheetOffset(renderer)).toBe(0);
  });

  it('stays open when released while moving back up, even if still far down', async () => {
    const onClose = jest.fn();
    const renderer = await renderSheet(true, onClose);
    drag(renderer, [
      [300, 300],
      [260, 400],
      [230, 500],
    ]);
    expect(onClose).not.toHaveBeenCalled();
    expect(sheetOffset(renderer)).toBe(0);
  });

  it('closes past the distance threshold WITHOUT snapping back into view', async () => {
    const onClose = jest.fn();
    const renderer = await renderSheet(true, onClose);
    drag(renderer, [
      [180, 300],
      [250, 600],
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
    // The bug: resetting to 0 here flashed the sheet back before the Modal hid.
    expect(sheetOffset(renderer)).toBeGreaterThan(0);
  });

  it('closes on a fast flick even when the distance is short', async () => {
    const onClose = jest.fn();
    const renderer = await renderSheet(true, onClose);
    drag(renderer, [
      [110, 10],
      [140, 20],
    ]);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('resets the offset when the sheet is reopened', async () => {
    const onClose = jest.fn();
    const renderer = await renderSheet(true, onClose);
    drag(renderer, [[300, 300]]);
    for (const visible of [false, true]) {
      await act(async () => {
        renderer.update(
          <ReminderSheet visible={visible} onClose={onClose}>
            <Text>body</Text>
          </ReminderSheet>,
        );
      });
    }
    expect(sheetOffset(renderer)).toBe(0);
  });

  it('calls the latest onClose, not the one from the first render', async () => {
    const first = jest.fn();
    const latest = jest.fn();
    const renderer = await renderSheet(true, first);
    await act(async () => {
      renderer.update(
        <ReminderSheet visible onClose={latest}>
          <Text>body</Text>
        </ReminderSheet>,
      );
    });
    drag(renderer, [[300, 300]]);
    expect(first).not.toHaveBeenCalled();
    expect(latest).toHaveBeenCalledTimes(1);
  });
});
