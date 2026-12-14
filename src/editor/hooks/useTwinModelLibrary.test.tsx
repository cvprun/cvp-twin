import type {ReactNode} from 'react';

import {act, renderHook} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {createTwinEditor} from '@/editor/hooks/useTwinEditor';
import {
  useTwinModelLibrary,
  type TwinModelLibraryOptions,
} from '@/editor/hooks/useTwinModelLibrary';
import TwinHostProvider from '@/host/HostProvider';
import {createFakeHost, FakeHostError} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import type {TwinModel} from '@/types/twin';

const MODEL: TwinModel = {
  id: 'model-1',
  project_id: 'project-1',
  name: '프레스',
  file_name: 'press.glb',
  byte_size: 2048,
  triangle_count: 1200,
  bbox: {w: 2, d: 1, h: 3, minY: -0.5},
  created_by: null,
  created_at: '2026-01-01T00:00:00.000Z',
  updated_at: '2026-01-01T00:00:00.000Z',
};

function renderLibrary(host: TwinHost, options: TwinModelLibraryOptions = {}) {
  const editor = createTwinEditor();
  const view = renderHook(() => useTwinModelLibrary(editor, options), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
  return {...view, editor};
}

/** 모델 묶음의 이름 바꾸기 · 지우기만 대역으로 바꾼 host. */
function modelsHost(models: Partial<NonNullable<TwinHost['models']>>) {
  const base = createFakeHost({models: [MODEL]});
  return createFakeHost({models: [MODEL]}, {models: {...base.models!, ...models}});
}

describe('useTwinModelLibrary', () => {
  it('host 의 모델 목록을 내고, 모델 묶음이 없으면 목록이 없다', () => {
    expect(
      renderLibrary(createFakeHost({models: [MODEL]})).result.current
    ).toMatchObject({models: [MODEL], enabled: true});
    expect(
      renderLibrary(createFakeHost({}, {models: undefined})).result.current
    ).toMatchObject({models: undefined, enabled: false});
  });

  it('놓으면 모델 이름으로 바닥에 앉혀 세션에 더한다', () => {
    const {result, editor} = renderLibrary(createFakeHost({models: [MODEL]}));

    act(() => result.current.place(MODEL, 2));

    expect(editor.store.getState().nodes[0]).toMatchObject({
      name: '프레스',
      position: [0, 1, 0],
      scale: [2, 2, 2],
      source: {kind: 'model', modelId: 'model-1', key: 'press.glb'},
    });
  });

  it('이름 바꾸기는 host 의 모델 이름을 고친다', () => {
    const rename = vi.fn();
    const {result} = renderLibrary(
      modelsHost({
        useUpdateModel: () => ({
          mutate: rename,
          mutateAsync: vi.fn(),
          isPending: false,
        }),
      })
    );

    act(() => result.current.rename(MODEL, '프레스 2호'));

    expect(rename).toHaveBeenCalledWith({modelId: 'model-1', name: '프레스 2호'});
  });

  it('씬이 쓰는 모델은 수를 들고 다시 묻고, 강제로 지우면 force 로 다시 부른다', async () => {
    const remove = vi.fn(async ({force}: {modelId: string; force?: boolean}) => {
      if (!force) {
        throw new FakeHostError('model_in_use', {scenes: 2});
      }
    });
    const onError = vi.fn();
    const {result} = renderLibrary(
      modelsHost({
        useDeleteModel: () => ({
          mutate: vi.fn(),
          mutateAsync: remove,
          isPending: false,
        }),
      }),
      {onError}
    );

    await act(() => result.current.remove(MODEL, false));
    expect(result.current.blockedDelete).toEqual({model: MODEL, count: 2});

    await act(() => result.current.remove(MODEL, true));
    expect(remove.mock.calls.map(([vars]) => vars)).toEqual([
      {modelId: 'model-1', force: false},
      {modelId: 'model-1', force: true},
    ]);
    expect(onError).not.toHaveBeenCalled();

    act(() => result.current.dismissBlocked());
    expect(result.current.blockedDelete).toBeNull();
  });

  it('다른 실패는 host 의 문구로 onError 에 알리고 던지지 않는다', async () => {
    const onError = vi.fn();
    const {result} = renderLibrary(
      modelsHost({
        useDeleteModel: () => ({
          mutate: vi.fn(),
          mutateAsync: () => Promise.reject(new Error('offline')),
          isPending: false,
        }),
      }),
      {onError}
    );

    await act(() => result.current.remove(MODEL, false));

    expect(onError).toHaveBeenCalledWith('offline');
    expect(result.current.blockedDelete).toBeNull();
  });
});
