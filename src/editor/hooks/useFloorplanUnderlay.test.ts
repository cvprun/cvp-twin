import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {useFloorplanUnderlay} from '@/editor/hooks/useFloorplanUnderlay';

/** 주소를 받으면 곧바로 읽었다고(또는 읽지 못했다고) 알리는 `Image` 대역. */
function stubImage({width = 400, height = 200, broken = false} = {}) {
  class FakeImage {
    width = width;
    height = height;
    onload: (() => void) | null = null;
    onerror: (() => void) | null = null;
    set src(_url: string) {
      if (broken) {
        this.onerror?.();
      } else {
        this.onload?.();
      }
    }
  }
  vi.stubGlobal('Image', FakeImage);
}

const PNG = new File(['png'], 'plan.png', {type: 'image/png'});
let revoke: ReturnType<typeof vi.spyOn>;

beforeEach(() => {
  let serial = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(
    () => `blob:underlay-${++serial}`
  );
  revoke = vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('useFloorplanUnderlay', () => {
  it('고른 그림을 폭 20 m · 그림 비율의 깊이로 깔고, 폭을 바꾸면 깊이가 따라온다', () => {
    stubImage();
    const {result} = renderHook(() => useFloorplanUnderlay());

    act(() => result.current.pickFile(PNG));
    expect(result.current.underlay).toEqual({
      url: 'blob:underlay-1',
      width: 20,
      depth: 10,
      opacity: 0.6,
    });

    act(() => result.current.setWidth(30));
    expect(result.current.underlay).toEqual({
      url: 'blob:underlay-1',
      width: 30,
      depth: 15,
      opacity: 0.6,
    });
    expect(revoke).not.toHaveBeenCalled();
  });

  it('걷으면 주소를 푼다', () => {
    stubImage();
    const {result} = renderHook(() => useFloorplanUnderlay());
    act(() => result.current.pickFile(PNG));

    act(() => result.current.clear());

    expect(result.current.underlay).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:underlay-1');
  });

  it('다른 그림을 깔면 앞의 주소를 푼다', () => {
    stubImage();
    const {result} = renderHook(() => useFloorplanUnderlay());
    act(() => result.current.pickFile(PNG));

    act(() => result.current.pickFile(PNG));

    expect(result.current.underlay?.url).toBe('blob:underlay-2');
    expect(revoke).toHaveBeenCalledTimes(1);
    expect(revoke).toHaveBeenCalledWith('blob:underlay-1');
  });

  // 전에는 단추로 걷을 때만 풀어, 깐 채로 편집기를 떠나면 그림이 페이지가 닫힐 때까지 메모리에 남았다.
  it('화면이 사라지면 깔린 그림의 주소를 푼다', () => {
    stubImage();
    const {result, unmount} = renderHook(() => useFloorplanUnderlay());
    act(() => result.current.pickFile(PNG));

    unmount();

    expect(revoke).toHaveBeenCalledWith('blob:underlay-1');
  });

  it('읽지 못한 그림은 깔지 않고 주소를 곧바로 푼다', () => {
    stubImage({broken: true});
    const {result} = renderHook(() => useFloorplanUnderlay());

    act(() => result.current.pickFile(PNG));

    expect(result.current.underlay).toBeNull();
    expect(revoke).toHaveBeenCalledWith('blob:underlay-1');
  });

  it('깔린 것이 없으면 폭을 바꿔도 아무것도 깔리지 않는다', () => {
    const {result} = renderHook(() => useFloorplanUnderlay());

    act(() => result.current.setWidth(30));

    expect(result.current.underlay).toBeNull();
  });
});
