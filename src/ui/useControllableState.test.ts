import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {
  type ControllableStateOptions,
  useControllableState,
} from '@/ui/useControllableState';

function renderState<T>(options: ControllableStateOptions<T>) {
  return renderHook(props => useControllableState(props), {initialProps: options});
}

describe('useControllableState', () => {
  describe('uncontrolled', () => {
    it('처음 값으로 시작하고 바꾸면 안의 값이 바뀌며 onChange 를 부른다', () => {
      const onChange = vi.fn();
      const {result} = renderState({defaultValue: 1, onChange});

      expect(result.current[0]).toBe(1);

      act(() => {
        result.current[1](2);
      });

      expect(result.current[0]).toBe(2);
      expect(onChange).toHaveBeenCalledExactlyOnceWith(2);
    });

    it('한 처리기 안의 갱신 함수는 앞의 결과에 이어 계산한다', () => {
      const onChange = vi.fn();
      const {result} = renderState({defaultValue: 1, onChange});

      act(() => {
        result.current[1](prev => prev + 1);
        result.current[1](prev => prev + 1);
      });

      expect(result.current[0]).toBe(3);
      expect(onChange.mock.calls).toEqual([[2], [3]]);
    });

    it('처음 값은 처음 그릴 때만 읽는다', () => {
      const {result, rerender} = renderState({defaultValue: 1});

      rerender({defaultValue: 5});

      expect(result.current[0]).toBe(1);
    });
  });

  describe('controlled', () => {
    it('바깥 값을 돌려주고, 바꾸기는 onChange 로 알릴 뿐 안에 사본을 두지 않는다', () => {
      const onChange = vi.fn();
      const {result, rerender} = renderState({value: 1, defaultValue: 0, onChange});

      act(() => {
        result.current[1](5);
      });

      // 바깥이 값을 받아들이지 않았으므로 그대로다.
      expect(result.current[0]).toBe(1);
      expect(onChange).toHaveBeenCalledExactlyOnceWith(5);

      rerender({value: 3, defaultValue: 0, onChange});
      expect(result.current[0]).toBe(3);
    });

    it('갱신 함수는 지금 그린 바깥 값을 받는다', () => {
      const onChange = vi.fn();
      const {result, rerender} = renderState({value: 10, defaultValue: 0, onChange});
      rerender({value: 20, defaultValue: 0, onChange});

      act(() => {
        result.current[1](prev => prev + 1);
      });

      expect(onChange).toHaveBeenCalledExactlyOnceWith(21);
    });

    it('바깥이 받아들이지 않은 값을 다시 골라도 onChange 를 부른다', () => {
      const onChange = vi.fn();
      const {result} = renderState({value: 1, defaultValue: 0, onChange});

      act(() => {
        result.current[1](5);
      });
      act(() => {
        result.current[1](5);
      });

      expect(onChange.mock.calls).toEqual([[5], [5]]);
    });

    it('uncontrolled 에서 controlled 로 바뀌면 경고 없이 바깥 값을 따른다', () => {
      const error = vi.spyOn(console, 'error');
      const warn = vi.spyOn(console, 'warn');
      try {
        const {result, rerender} = renderState<number>({defaultValue: 1});
        act(() => {
          result.current[1](2);
        });

        rerender({value: 7, defaultValue: 1});

        expect(result.current[0]).toBe(7);
        expect(error).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
      } finally {
        error.mockRestore();
        warn.mockRestore();
      }
    });
  });

  it('같은 값에는 onChange 를 부르지 않는다', () => {
    const item = {id: 'a'};
    const onUncontrolled = vi.fn();
    const onControlled = vi.fn();
    const uncontrolled = renderState({defaultValue: item, onChange: onUncontrolled});
    const controlled = renderState({value: 1, defaultValue: 0, onChange: onControlled});

    act(() => {
      uncontrolled.result.current[1](item);
      uncontrolled.result.current[1](prev => prev);
      controlled.result.current[1](1);
    });

    expect(onUncontrolled).not.toHaveBeenCalled();
    expect(onControlled).not.toHaveBeenCalled();
  });

  it('setValue 는 렌더가 거듭되어도 같은 함수다', () => {
    const {result, rerender} = renderState({defaultValue: 1, onChange: vi.fn()});
    const first = result.current[1];

    act(() => {
      result.current[1](2);
    });
    rerender({defaultValue: 1, onChange: vi.fn()});

    expect(result.current[1]).toBe(first);
  });
});
