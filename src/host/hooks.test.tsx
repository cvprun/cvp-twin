import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import {
  useHostLimits,
  useImportModel,
  useModelContentUrl,
  useScreenImages,
} from '@/host/hooks';
import type {TwinHost} from '@/host/host';
import {TWIN_DEFAULT_LIMITS} from '@/lib/twin/limits';

function wrapperOf(host: TwinHost) {
  return ({children}: {children: ReactNode}) => (
    <TwinHostProvider host={host}>{children}</TwinHostProvider>
  );
}

describe('useHostLimits', () => {
  it('host 가 한도를 주지 않으면 기본값이다', () => {
    const {result} = renderHook(() => useHostLimits(), {
      wrapper: wrapperOf(createFakeHost()),
    });

    expect(result.current).toEqual(TWIN_DEFAULT_LIMITS);
  });

  it('host 가 준 항목만 바꾸고 나머지는 기본값으로 채운다', () => {
    const host = createFakeHost({}, {limits: {screenImageMaxBytes: 1024 * 1024}});
    const {result} = renderHook(() => useHostLimits(), {wrapper: wrapperOf(host)});

    expect(result.current).toEqual({
      ...TWIN_DEFAULT_LIMITS,
      screenImageMaxBytes: 1024 * 1024,
    });
  });

  it('같은 host 에서는 다시 그려도 같은 객체다', () => {
    const host = createFakeHost({}, {limits: {modelMaxBytes: 4096}});
    const {result, rerender} = renderHook(() => useHostLimits(), {
      wrapper: wrapperOf(host),
    });
    const first = result.current;

    rerender();

    expect(result.current).toBe(first);
  });
});

describe('useModelContentUrl', () => {
  it('host 의 주소 함수를 부르고, 모델 목록이 바뀌면 새 함수를 낸다', async () => {
    const urls: Record<string, string> = {};
    const host = createFakeHost(
      {},
      {modelContentUrl: ({modelId}) => urls[modelId] ?? null}
    );
    const {result} = renderHook(
      () => ({url: useModelContentUrl(), importModel: useImportModel()}),
      {wrapper: wrapperOf(host)}
    );
    const first = result.current.url;
    expect(first({modelId: 'model-1', key: 'press.glb'})).toBeNull();

    // 모델을 올리면 그 주소가 생긴다(파일을 메모리에 두는 host).
    let modelId = '';
    await act(async () => {
      const model = await result.current.importModel.mutateAsync({
        file: new File(['glb'], 'press.glb'),
        name: 'press',
        triangleCount: 12,
        bbox: {w: 1, h: 1, d: 1, minY: 0},
      });
      modelId = model.id;
      urls[model.id] = `blob:${model.id}`;
    });

    expect(result.current.url).not.toBe(first);
    expect(result.current.url({modelId, key: 'press.glb'})).toBe(`blob:${modelId}`);
  });

  it('모델 목록이 그대로면 같은 함수다', () => {
    const {result, rerender} = renderHook(() => useModelContentUrl(), {
      wrapper: wrapperOf(createFakeHost()),
    });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });

  it('주소가 목록과 무관하다고 알린 host 에서는 목록을 읽지 않고, 목록이 바뀌어도 같은 함수다', async () => {
    const base = createFakeHost(
      {stableContentUrl: true},
      {modelContentUrl: ({modelId, key}) => `/models/${modelId}/${key}`}
    );
    const useModels = vi.fn(base.models!.useModels);
    const host: TwinHost = {...base, models: {...base.models!, useModels}};
    const {result} = renderHook(
      () => ({url: useModelContentUrl(), importModel: useImportModel()}),
      {wrapper: wrapperOf(host)}
    );
    const first = result.current.url;

    await act(async () => {
      await result.current.importModel.mutateAsync({
        file: new File(['glb'], 'press.glb'),
        name: 'press',
        triangleCount: 12,
        bbox: {w: 1, h: 1, d: 1, minY: 0},
      });
    });

    expect(useModels).not.toHaveBeenCalled();
    expect(result.current.url).toBe(first);
    expect(first({modelId: 'model-1', key: 'press.glb'})).toBe(
      '/models/model-1/press.glb'
    );
  });

  it('표시가 거짓이면 알리지 않은 것과 같이 목록을 읽는다', () => {
    const base = createFakeHost({stableContentUrl: false});
    const useModels = vi.fn(base.models!.useModels);
    const host: TwinHost = {...base, models: {...base.models!, useModels}};

    renderHook(() => useModelContentUrl(), {wrapper: wrapperOf(host)});

    expect(useModels).toHaveBeenCalled();
  });
});

describe('useScreenImages', () => {
  it('읽기 인자를 host 에 그대로 넘긴다', () => {
    const base = createFakeHost();
    const useList = vi.fn(base.screenImages!.useScreenImages);
    const host: TwinHost = {
      ...base,
      screenImages: {...base.screenImages!, useScreenImages: useList},
    };

    renderHook(() => useScreenImages({enabled: false}), {wrapper: wrapperOf(host)});
    expect(useList).toHaveBeenLastCalledWith({enabled: false});

    renderHook(() => useScreenImages(), {wrapper: wrapperOf(host)});
    expect(useList).toHaveBeenLastCalledWith(undefined);
  });

  it('묶음이 없는 host 에서는 인자와 상관없이 빈 목록이다', () => {
    const host = createFakeHost({}, {screenImages: undefined});

    const {result} = renderHook(() => useScreenImages({enabled: false}), {
      wrapper: wrapperOf(host),
    });

    expect(result.current).toEqual({data: [], isLoading: false, isError: false});
  });
});
