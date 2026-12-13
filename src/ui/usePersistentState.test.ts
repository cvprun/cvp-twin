import {act, renderHook} from '@testing-library/react';
import {afterEach, describe, expect, it, vi} from 'vitest';

import {usePersistentState} from '@/ui/usePersistentState';

const KEY = 'test.persistent';

describe('usePersistentState', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('저장된 값이 없으면 기본값으로 시작하고 저장소에 쓰지 않는다', () => {
    const {result} = renderHook(() => usePersistentState(KEY, {size: 1}));

    expect(result.current[0]).toEqual({size: 1});
    expect(localStorage.getItem(KEY)).toBeNull();
  });

  it('저장된 값을 JSON 으로 읽고, 바꾸면 JSON 으로 쓴다', () => {
    localStorage.setItem(KEY, '{"size":3}');
    const {result} = renderHook(() => usePersistentState(KEY, {size: 1}));

    expect(result.current[0]).toEqual({size: 3});

    act(() => {
      result.current[1]({size: 4});
    });

    expect(result.current[0]).toEqual({size: 4});
    expect(localStorage.getItem(KEY)).toBe('{"size":4}');
  });

  it('parse · serialize 를 주면 그것으로 읽고 쓴다', () => {
    localStorage.setItem(KEY, '400');
    const options = {parse: (raw: string) => Number(raw), serialize: String};
    const {result} = renderHook(() => usePersistentState(KEY, 288, options));

    expect(result.current[0]).toBe(400);

    act(() => {
      result.current[1](prev => prev + 1);
      result.current[1](prev => prev + 1);
    });

    expect(result.current[0]).toBe(402);
    expect(localStorage.getItem(KEY)).toBe('402');
  });

  it('parse 가 undefined 를 돌려주거나 던지면 기본값으로 시작한다', () => {
    localStorage.setItem(KEY, '5000');
    const rejected = renderHook(() =>
      usePersistentState(KEY, 288, {parse: () => undefined})
    );
    expect(rejected.result.current[0]).toBe(288);

    localStorage.setItem(KEY, '{broken');
    const broken = renderHook(() => usePersistentState(KEY, 288));
    expect(broken.result.current[0]).toBe(288);
  });

  it('저장된 null 은 기본값이 아니라 null 이다', () => {
    localStorage.setItem(KEY, 'null');
    const {result} = renderHook(() => usePersistentState<number | null>(KEY, 1));

    expect(result.current[0]).toBeNull();
  });

  it('저장소가 던지면 기본값으로 동작하고 바꾸기도 화면에는 그대로 된다', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new DOMException('denied', 'SecurityError');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new DOMException('full', 'QuotaExceededError');
    });
    const {result} = renderHook(() => usePersistentState(KEY, 288));

    expect(result.current[0]).toBe(288);

    act(() => {
      result.current[1](300);
    });

    expect(result.current[0]).toBe(300);
  });

  it('저장소가 없는 환경에서도 기본값으로 동작한다', () => {
    vi.stubGlobal('localStorage', undefined);
    const {result} = renderHook(() => usePersistentState(KEY, 288));

    expect(result.current[0]).toBe(288);

    act(() => {
      result.current[1](300);
    });

    expect(result.current[0]).toBe(300);
  });
});
