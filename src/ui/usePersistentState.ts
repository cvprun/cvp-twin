import {
  type SetStateAction,
  useCallback,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';

export interface PersistentStateOptions<T> {
  /**
   * 저장된 글을 값으로 읽는다. `undefined` 를 돌려주거나 던지면 기본값으로 시작한다(상수를 바꾼 뒤의 옛 값 ·
   * 손상된 값). 없으면 `JSON.parse`.
   */
  parse?: (raw: string) => T | undefined;
  /** 값을 저장할 글로 바꾼다. 없으면 `JSON.stringify`. */
  serialize?: (value: T) => string;
}

/**
 * `localStorage` 의 `key` 에 남는 상태. 처음 그릴 때 저장된 값을 읽고, `setValue` 로 바꿀 때마다 쓴다.
 *
 * `localStorage` 를 쓸 수 없는 환경(사생활 보호 모드 · 용량 초과 · 저장소가 없는 실행 환경)에서는 예외를 삼키고
 * 기본값으로 시작하며 기억하지 못할 뿐이다. `key` 는 처음 그릴 때만 읽으므로 그리는 동안 바꾸지 않는다. 저장은
 * 부를 때마다 하므로, 끄는 동안 값이 계속 바뀌는 것은 손을 뗄 때 한 번만 부른다(`useResizableSidebar` 의
 * `onWidthCommit`).
 *
 * 라이브러리에서는 L3 화면의 기본 동작만 쓴다(D9). L1 조각은 저장소를 만지지 않는다.
 */
export function usePersistentState<T>(
  key: string,
  defaultValue: T,
  options: PersistentStateOptions<T> = {}
): [T, (next: SetStateAction<T>) => void] {
  const {parse = JSON.parse as (raw: string) => T, serialize = JSON.stringify} =
    options;
  const [value, setState] = useState(() => readStored(key, defaultValue, parse));

  // 갱신 함수가 받을 최신 값. 렌더 중에는 ref 를 만지지 않으므로(React Compiler) 그린 뒤에 맞춘다.
  const latest = useRef(value);
  useLayoutEffect(() => {
    latest.current = value;
  }, [value]);

  const setValue = useCallback(
    (next: SetStateAction<T>) => {
      const resolved =
        typeof next === 'function' ? (next as (prev: T) => T)(latest.current) : next;
      latest.current = resolved;
      setState(resolved);
      writeStored(key, resolved, serialize);
    },
    [key, serialize]
  );

  return [value, setValue];
}

function readStored<T>(
  key: string,
  defaultValue: T,
  parse: (raw: string) => T | undefined
): T {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) {
      return defaultValue;
    }
    const parsed = parse(raw);
    return parsed === undefined ? defaultValue : parsed;
  } catch {
    // 저장소를 쓸 수 없거나 저장된 글을 읽지 못했다.
    return defaultValue;
  }
}

function writeStored<T>(key: string, value: T, serialize: (value: T) => string): void {
  try {
    localStorage.setItem(key, serialize(value));
  } catch {
    // 사생활 보호 모드 · 용량 초과면 다음 방문에 기억하지 못할 뿐이다.
  }
}
