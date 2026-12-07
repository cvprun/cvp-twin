import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it} from 'vitest';

import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost} from '@/host/fake-host';
import {useImportModel, useModelContentUrl} from '@/host/hooks';

function wrapperOf(host: ReturnType<typeof createFakeHost>) {
  return ({children}: {children: ReactNode}) => (
    <TwinHostProvider host={host}>{children}</TwinHostProvider>
  );
}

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
    await act(async () => {
      const model = await result.current.importModel.mutateAsync({
        file: new File(['glb'], 'press.glb'),
        name: 'press',
        triangleCount: 12,
        bbox: {w: 1, h: 1, d: 1, minY: 0},
      });
      urls[model.id] = `blob:${model.id}`;
    });

    expect(result.current.url).not.toBe(first);
    expect(result.current.url({modelId: 'model-1', key: 'press.glb'})).toBe(
      'blob:model-1'
    );
  });

  it('모델 목록이 그대로면 같은 함수다', () => {
    const {result, rerender} = renderHook(() => useModelContentUrl(), {
      wrapper: wrapperOf(createFakeHost()),
    });
    const first = result.current;
    rerender();
    expect(result.current).toBe(first);
  });
});
