import {renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {
  useTwinViewHotkeys,
  type TwinViewHotkeyHandlers,
} from '@/canvas/useTwinViewHotkeys';

function handlers(
  overrides: Partial<TwinViewHotkeyHandlers> = {}
): TwinViewHotkeyHandlers {
  return {
    preset: vi.fn(),
    fit: vi.fn(),
    nextCamera: vi.fn(),
    exitCamera: vi.fn(),
    ...overrides,
  };
}

function fireKey(init: KeyboardEventInit, target: EventTarget = window): KeyboardEvent {
  const event = new KeyboardEvent('keydown', {
    bubbles: true,
    cancelable: true,
    ...init,
  });
  target.dispatchEvent(event);
  return event;
}

describe('useTwinViewHotkeys', () => {
  afterEach(() => {
    document.body.innerHTML = '';
  });

  it('Numpad 7/1/3 이 축 프리셋, Shift 는 반대면', () => {
    const h = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(true, h));

    const event = fireKey({code: 'Numpad7', key: '7'});
    fireKey({code: 'Numpad1', key: '1', shiftKey: true});
    fireKey({code: 'Numpad3', key: 'PageDown'});
    unmount();

    expect(h.preset).toHaveBeenNthCalledWith(1, 'top', false);
    expect(h.preset).toHaveBeenNthCalledWith(2, 'front', true);
    expect(h.preset).toHaveBeenNthCalledWith(3, 'side', false);
    expect(event.defaultPrevented).toBe(true);
  });

  it('Numpad 5 는 맞춤, Numpad 0 은 다음 카메라', () => {
    const h = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(true, h));

    fireKey({code: 'Numpad5', key: '5'});
    fireKey({code: 'Numpad0', key: '0'});
    unmount();

    expect(h.fit).toHaveBeenCalledTimes(1);
    expect(h.nextCamera).toHaveBeenCalledTimes(1);
  });

  it('Ctrl+Alt+Numpad 0 은 핸들러가 있을 때만 시점 맞추기', () => {
    const without = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(true, without));
    const ignored = fireKey({code: 'Numpad0', key: '0', ctrlKey: true, altKey: true});
    unmount();
    expect(without.nextCamera).not.toHaveBeenCalled();
    expect(ignored.defaultPrevented).toBe(false);

    const align = vi.fn();
    const withAlign = handlers({alignCameraToView: align});
    const second = renderHook(() => useTwinViewHotkeys(true, withAlign));
    const handled = fireKey({code: 'Numpad0', key: '0', ctrlKey: true, altKey: true});
    second.unmount();
    expect(align).toHaveBeenCalledTimes(1);
    expect(handled.defaultPrevented).toBe(true);
  });

  it('Esc 는 카메라 뷰 해제를 부르되 기본 동작은 막지 않는다', () => {
    const h = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(true, h));
    const event = fireKey({key: 'Escape', code: 'Escape'});
    unmount();

    expect(h.exitCamera).toHaveBeenCalledTimes(1);
    expect(event.defaultPrevented).toBe(false);
  });

  it('입력 위젯에 포커스가 있으면 무시한다', () => {
    const input = document.createElement('input');
    document.body.appendChild(input);
    input.focus();
    const h = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(true, h));

    fireKey({code: 'Numpad7', key: '7'}, input);
    unmount();

    expect(h.preset).not.toHaveBeenCalled();
  });

  it('숫자열 키와 Ctrl 조합은 매핑하지 않는다', () => {
    const h = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(true, h));

    fireKey({code: 'Digit7', key: '7'});
    fireKey({code: 'Numpad7', key: '7', ctrlKey: true});
    unmount();

    expect(h.preset).not.toHaveBeenCalled();
  });

  it('enabled 가 false 면 아무것도 걸지 않는다', () => {
    const h = handlers();
    const {unmount} = renderHook(() => useTwinViewHotkeys(false, h));
    fireKey({code: 'Numpad5', key: '5'});
    unmount();
    expect(h.fit).not.toHaveBeenCalled();
  });
});
