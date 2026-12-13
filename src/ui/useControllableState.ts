import {
  type SetStateAction,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export interface ControllableStateOptions<T> {
  /** 바깥이 정한 값. `undefined` 가 아니면 controlled 다(그래서 `T` 에 `undefined` 를 넣지 않는다. 없음은 `null`). */
  value?: T;
  /** uncontrolled 일 때의 처음 값. 처음 그릴 때만 읽는다. */
  defaultValue: T;
  /** 값이 바뀔 때 새 값으로 부른다. 지금 값과 같으면(`Object.is`) 부르지 않는다. */
  onChange?: (value: T) => void;
}

/**
 * `value` · `defaultValue` · `onChange` 셋을 받는 상태(D5, Radix 와 같은 규약).
 *
 * controlled 면 안에 사본을 두지 않고 `value` 를 그대로 돌려준다. 바꾸기는 `onChange` 로 알릴 뿐이고, 바깥이
 * `value` 를 바꾸지 않으면 그대로다. uncontrolled 면 안의 상태를 바꾸고 `onChange` 도 부른다. uncontrolled 에서
 * controlled 로 바뀌면 경고 없이 바깥 값을 따른다.
 *
 * 돌려주는 `setValue` 는 `useState` 의 것처럼 렌더마다 같고 갱신 함수(`prev => next`)도 받는다. uncontrolled 에서
 * 한 처리기 안에 갱신 함수를 거듭 부르면 앞의 결과에 이어 계산한다. controlled 에서는 바깥이 다시 그리기 전까지
 * 그린 `value` 를 기준으로 계산한다. `T` 가 함수면 갱신 함수와 가를 수 없으므로 함수 값은 담지 않는다.
 */
export function useControllableState<T>({
  value,
  defaultValue,
  onChange,
}: ControllableStateOptions<T>): [T, (next: SetStateAction<T>) => void] {
  const [uncontrolled, setUncontrolled] = useState(defaultValue);
  const controlled = value !== undefined;
  const current = controlled ? value : uncontrolled;

  // 처리기가 읽는 최신 값. 렌더 중에는 ref 를 만지지 않으므로(React Compiler) 그린 뒤에 맞춘다.
  const latest = useRef({controlled, current, onChange});
  useLayoutEffect(() => {
    latest.current = {controlled, current, onChange};
  }, [controlled, current, onChange]);

  const setValue = useCallback((next: SetStateAction<T>) => {
    const state = latest.current;
    const resolved =
      typeof next === 'function' ? (next as (prev: T) => T)(state.current) : next;
    if (Object.is(resolved, state.current)) {
      return;
    }
    if (!state.controlled) {
      // 다음 렌더 전에 다시 불려도 이 값에 이어 계산한다.
      state.current = resolved;
      setUncontrolled(resolved);
    }
    state.onChange?.(resolved);
  }, []);

  return [current, setValue];
}
