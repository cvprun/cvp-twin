import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {
  useTwinLeaveGuard,
  type TwinLeaveGuardOptions,
} from '@/editor/hooks/useTwinLeaveGuard';

function renderGuard(initial: TwinLeaveGuardOptions) {
  return renderHook((options: TwinLeaveGuardOptions) => useTwinLeaveGuard(options), {
    initialProps: initial,
  });
}

/** 창의 `beforeunload` 를 일으키고 막혔는가를 돌려준다. */
function beforeUnloadBlocked(): boolean {
  const event = new Event('beforeunload', {cancelable: true});
  window.dispatchEvent(event);
  return event.defaultPrevented;
}

describe('useTwinLeaveGuard', () => {
  it('바뀐 것이 없으면 곧바로 간다', () => {
    const go = vi.fn();
    const {result} = renderGuard({dirty: false});

    act(() => result.current.leave(go));

    expect(go).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(false);
  });

  it('바뀐 것이 있으면 기다리고, 확인하면 간다', () => {
    const go = vi.fn();
    const {result} = renderGuard({dirty: true});

    act(() => result.current.leave(go));
    expect(go).not.toHaveBeenCalled();
    expect(result.current.pending).toBe(true);

    act(() => result.current.confirm());
    expect(go).toHaveBeenCalledTimes(1);
    expect(result.current.pending).toBe(false);
  });

  it('취소하면 가지 않고 기다림을 걷는다', () => {
    const go = vi.fn();
    const {result} = renderGuard({dirty: true});

    act(() => result.current.leave(go));
    act(() => result.current.cancel());

    expect(go).not.toHaveBeenCalled();
    expect(result.current.pending).toBe(false);
  });

  it('바뀐 것이 있을 때만 창을 닫기 전에 붙잡는다', () => {
    const {rerender, unmount} = renderGuard({dirty: false});
    expect(beforeUnloadBlocked()).toBe(false);

    rerender({dirty: true});
    expect(beforeUnloadBlocked()).toBe(true);

    rerender({dirty: false});
    expect(beforeUnloadBlocked()).toBe(false);

    rerender({dirty: true});
    unmount();
    expect(beforeUnloadBlocked()).toBe(false);
  });

  it('바뀜 상태를 처음과 바뀔 때마다 알리고, 처리기가 바뀌어도 다시 알리지 않는다', () => {
    const first = vi.fn();
    const second = vi.fn();
    const {rerender} = renderGuard({dirty: false, onDirtyChange: first});
    expect(first).toHaveBeenCalledWith(false);

    rerender({dirty: false, onDirtyChange: second});
    expect(second).not.toHaveBeenCalled();

    rerender({dirty: true, onDirtyChange: second});
    expect(second).toHaveBeenCalledWith(true);
    expect(first).toHaveBeenCalledTimes(1);
  });
});
