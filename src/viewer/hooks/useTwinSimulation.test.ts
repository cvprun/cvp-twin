import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {useTwinSimulation} from '@/viewer/hooks/useTwinSimulation';
import type {TwinScenario} from '@/types/twin';

/** rAF · performance 까지 가짜로 돌려 재생 위치를 시간으로 확인한다. */
const FAKE = {
  toFake: [
    'setTimeout',
    'clearTimeout',
    'Date',
    'requestAnimationFrame',
    'cancelAnimationFrame',
    'performance',
  ] as const,
};

function scenario(id: string, durationMs = 10_000): TwinScenario {
  return {
    id,
    name: id,
    spec: {
      version: 1,
      durationMs,
      seed: 7,
      initial: {'tank::level': 0},
      events: [{kind: 'ramp', t: 0, key: 'tank::level', from: 0, to: 100, durationMs}],
    },
  } as unknown as TwinScenario;
}

beforeEach(() => {
  vi.useFakeTimers({toFake: [...FAKE.toFake]});
});

afterEach(() => {
  vi.useRealTimers();
});

async function advance(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('useTwinSimulation', () => {
  it('각본이 없으면 idle 이고 값이 없다', () => {
    const {result} = renderHook(() => useTwinSimulation(null));

    expect(result.current.status).toBe('idle');
    expect(result.current.values).toEqual({});
    expect(result.current.updatedAt).toBeNull();
  });

  // 스크럽이 앞뒤로 뛰어도 같은 시각은 같은 값이어야 한다.
  it('위치의 값을 각본에서 계산한다', () => {
    const {result} = renderHook(() => useTwinSimulation(scenario('s1')));
    expect(result.current.mode).toBe('simulated');
    expect(result.current.values).toEqual({'tank::level': 0});

    act(() => result.current.seek(2500));
    expect(result.current.values['tank::level']).toBe(25);

    act(() => result.current.seek(-100));
    expect(result.current.positionMs).toBe(0);
  });

  it('재생하면 실제 경과 시간만큼 나아간다', async () => {
    const {result} = renderHook(() => useTwinSimulation(scenario('s1')));

    act(() => result.current.setPlaying(true));
    await advance(1000);

    expect(result.current.playing).toBe(true);
    expect(result.current.positionMs).toBeGreaterThan(900);
    expect(result.current.positionMs).toBeLessThanOrEqual(1000);
  });

  it('반복이 기본이라 끝을 넘으면 처음으로 돈다. 반복을 끄면 끝에서 멈춘다', async () => {
    const {result} = renderHook(() => useTwinSimulation(scenario('s1', 500)));

    act(() => result.current.setPlaying(true));
    await advance(700);
    expect(result.current.positionMs).toBeLessThan(500);

    act(() => result.current.setLoop(false));
    await advance(700);
    expect(result.current.positionMs).toBe(500);
    expect(result.current.playing).toBe(false);
  });

  it('각본을 바꾸면 처음으로 돌아간다', () => {
    const {result, rerender} = renderHook(({value}) => useTwinSimulation(value), {
      initialProps: {value: scenario('s1')},
    });
    act(() => result.current.seek(4000));

    rerender({value: scenario('s2')});

    expect(result.current.positionMs).toBe(0);
  });
});
