import type {ReactNode} from 'react';

import {act, renderHook, waitFor} from '@testing-library/react';
import {describe, expect, it, vi} from 'vitest';

import {createTwinEditor, type TwinEditor} from '@/editor/hooks/useTwinEditor';
import {
  useTwinSceneEditing,
  type SceneEditingCanvasHandle,
  type TwinSceneEditingOptions,
} from '@/editor/hooks/useTwinSceneEditing';
import TwinHostProvider from '@/host/HostProvider';
import {
  createFakeHost,
  fakeScene,
  FakeHostError,
  type FakeTwinHost,
} from '@/host/fake-host';
import type {TwinHost} from '@/host/host';
import {createTwinNode, parseTwinDocument} from '@/lib/twin/document';
import type {TwinBindingInput} from '@/schemas/twin';
import type {TwinBinding} from '@/types/twin';

const NODES = [
  createTwinNode(
    {kind: 'primitive', primitive: 'box', params: {}},
    {id: 'belt-1', name: '컨베이어 1'}
  ),
  createTwinNode(
    {kind: 'primitive', primitive: 'cylinder', params: {}},
    {id: 'lamp-1', name: '경광등'}
  ),
];

const BINDING = {
  id: 'b1',
  nodeId: 'lamp-1',
  slot: 'state',
  kind: 'value',
  key: 'lamp-1.state',
  target: {initial: true, input: {kind: 'toggle'}},
  rules: {},
} as TwinBinding;

/** 세션이 드는 꼴(서버가 매긴 id 가 없다). 서버는 모르는 키가 있는 바인딩을 거절한다. */
const {id: _bindingId, ...BINDING_REST} = BINDING;
const BINDING_INPUT = BINDING_REST as TwinBindingInput;

const SCENE = fakeScene({
  version: 3,
  document: {version: 2, units: 'meter', nodes: NODES},
  bindings: [BINDING],
});

/** 세션 하나를 가짜 host 위의 씬에 잇고, 씬이 세션에 실릴 때까지 기다린다. */
async function renderEditing(
  host: FakeTwinHost = createFakeHost({scene: SCENE}),
  options: TwinSceneEditingOptions = {}
) {
  const editor = createTwinEditor();
  const view = renderHook(() => useTwinSceneEditing(editor, 'scene-1', options), {
    wrapper: ({children}: {children: ReactNode}) => (
      <TwinHostProvider host={host}>{children}</TwinHostProvider>
    ),
  });
  await waitFor(() => expect(editor.store.getState().nodes).toHaveLength(2));
  return {...view, editor, host};
}

/** 선 캔버스의 `ref`. `capture` 가 썸네일을 낸다. */
function canvasWith(capture: () => string | null): {
  current: SceneEditingCanvasHandle | null;
} {
  return {current: {capture}};
}

/** `belt-1` 을 끌어 옮긴다(드래그 한 번). */
function move(editor: TwinEditor) {
  act(() => {
    editor.actions.beginTransform();
    editor.actions.commitTransform('belt-1', {
      position: [5, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
  });
}

/** host 의 저장 경로 셋을 감싸 부른 순서를 남긴다. 감싼 경로는 그 host 의 메모리에 그대로 쓴다. */
function recordingHost(overrides: Partial<TwinHost> = {}) {
  const calls: string[] = [];
  const host = createFakeHost({scene: SCENE});
  const save = host.useSaveDocument;
  const replace = host.useReplaceBindings;
  Object.assign(host, {
    useSaveDocument: () => {
      const mutation = save();
      return {
        ...mutation,
        mutateAsync: async (input: Parameters<typeof mutation.mutateAsync>[0]) => {
          calls.push('document');
          return mutation.mutateAsync(input);
        },
      };
    },
    useReplaceBindings: () => {
      const mutation = replace();
      return {
        ...mutation,
        mutateAsync: async (input: Parameters<typeof mutation.mutateAsync>[0]) => {
          calls.push('bindings');
          return mutation.mutateAsync(input);
        },
      };
    },
    thumbnail: {
      save: async () => {
        calls.push('thumbnail');
      },
    },
    ...overrides,
  } satisfies Partial<TwinHost>);
  return {host, calls};
}

describe('useTwinSceneEditing — 싣기', () => {
  it('받은 씬의 노드와 바인딩을 세션에 싣고, 바뀜도 되돌리기 기록도 없다', async () => {
    const {result, editor} = await renderEditing();

    expect(result.current.phase).toBe('ready');
    expect(result.current.scene?.version).toBe(3);
    expect(result.current.canAuthor).toBe(true);
    const state = editor.store.getState();
    expect(state.bindings).toEqual([
      {
        nodeId: 'lamp-1',
        slot: 'state',
        kind: 'value',
        key: 'lamp-1.state',
        target: {initial: true, input: {kind: 'toggle'}},
        rules: {},
      },
    ]);
    expect(state.dirty).toBe(false);
    expect(editor.store.temporal.getState().pastStates).toHaveLength(0);
  });

  it('저장 뒤 host 의 씬이 바뀌어도 다시 싣지 않아 되돌리기 기록이 남는다', async () => {
    const {result, editor, host} = await renderEditing();
    move(editor);

    await act(() => result.current.save());

    expect(host.state.scene?.version).toBe(4);
    expect(editor.store.getState().dirty).toBe(false);
    act(() => editor.history.undo());
    expect(editor.store.getState().nodes[0].position).toEqual([0, 0, 0]);
  });

  it('받는 중 · 실패 단계를 내고, 다시 시도는 씬을 다시 받는다', () => {
    const refetch = vi.fn(async () => ({}));
    const failing = createFakeHost(
      {},
      {
        useScene: () => ({
          data: undefined,
          isLoading: false,
          isError: true,
          error: new Error('down'),
          refetch,
        }),
      }
    );
    const {result} = renderHook(
      () => useTwinSceneEditing(createTwinEditor(), 'scene-1'),
      {
        wrapper: ({children}: {children: ReactNode}) => (
          <TwinHostProvider host={failing}>{children}</TwinHostProvider>
        ),
      }
    );

    expect(result.current.phase).toBe('failed');
    result.current.retry();
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it('없는 씬은 ready 이고 scene 이 null 이다', () => {
    const {result} = renderHook(
      () => useTwinSceneEditing(createTwinEditor(), 'scene-1'),
      {
        wrapper: ({children}: {children: ReactNode}) => (
          <TwinHostProvider host={createFakeHost({scene: null})}>
            {children}
          </TwinHostProvider>
        ),
      }
    );

    expect(result.current.phase).toBe('ready');
    expect(result.current.scene).toBeNull();
  });
});

describe('useTwinSceneEditing — 저장', () => {
  it('검사 → 문서 → 썸네일 → 바인딩 순서로 저장하고 onSaved 로 알린다', async () => {
    const {host, calls} = recordingHost();
    const onSaved = vi.fn();
    const {result, editor} = await renderEditing(host, {
      onSaved,
      canvasRef: canvasWith(() => 'data:image/webp;base64,AA=='),
    });
    move(editor);
    act(() =>
      editor.actions.setBindings([
        ...editor.store.getState().bindings,
        {...BINDING_INPUT, slot: 'speed', key: 'lamp-1.speed'} as TwinBindingInput,
      ])
    );

    await act(() => result.current.save());

    expect(calls).toEqual(['document', 'thumbnail', 'bindings']);
    expect(host.state.scene?.bindings).toHaveLength(2);
    expect(editor.store.getState()).toMatchObject({dirty: false, bindingsDirty: false});
    expect(onSaved).toHaveBeenCalledWith(
      expect.objectContaining({sceneId: 'scene-1', version: 4})
    );
    expect(onSaved.mock.calls[0][0].bindings).toHaveLength(2);
  });

  it('바인딩이 그대로면 바인딩은 보내지 않는다', async () => {
    const {host, calls} = recordingHost();
    const {result, editor} = await renderEditing(host);
    move(editor);

    await act(() => result.current.save());

    expect(calls).toEqual(['document']);
  });

  it('미완성 바인딩이 있으면 아무것도 보내지 않고 오류를 남긴다', async () => {
    const {host, calls} = recordingHost();
    const {result, editor} = await renderEditing(host);
    act(() => editor.actions.setBindings([{...BINDING, target: {}} as TwinBinding]));

    await act(() => result.current.save());

    expect(calls).toEqual([]);
    expect(result.current.saveError).toBe(
      '데이터 연결에 빈 칸이나 틀린 별칭 키가 있어 저장하지 않았습니다. 표시된 오브젝트를 확인하세요.'
    );
    expect(editor.store.getState().bindingsDirty).toBe(true);
  });

  it('썸네일 실패는 저장을 막지 않는다', async () => {
    const {host} = recordingHost({
      thumbnail: {save: () => Promise.reject(new Error('quota'))},
    });
    const onSaved = vi.fn();
    const {result, editor} = await renderEditing(host, {
      onSaved,
      canvasRef: canvasWith(() => 'data:image/webp;base64,AA=='),
    });
    move(editor);

    await act(() => result.current.save());

    expect(result.current.saveError).toBeNull();
    expect(editor.store.getState().dirty).toBe(false);
    expect(onSaved).toHaveBeenCalledTimes(1);
  });

  it('썸네일 묶음이 없으면 캔버스를 찍지 않는다', async () => {
    const {host, calls} = recordingHost({thumbnail: undefined});
    const capture = vi.fn(() => 'data:image/webp;base64,AA==');
    const {result, editor} = await renderEditing(host, {
      canvasRef: canvasWith(capture),
    });
    move(editor);

    await act(() => result.current.save());

    expect(capture).not.toHaveBeenCalled();
    expect(calls).toEqual(['document']);
    expect(host.state.scene?.version).toBe(4);
  });

  it('캔버스가 서기 전이거나 캔버스를 잇지 않았으면 썸네일 없이 저장한다', async () => {
    const before = recordingHost();
    const notReady = await renderEditing(before.host, {canvasRef: {current: null}});
    move(notReady.editor);
    await act(() => notReady.result.current.save());
    expect(before.calls).toEqual(['document']);
    notReady.unmount();

    const without = recordingHost();
    const unwired = await renderEditing(without.host);
    move(unwired.editor);
    await act(() => unwired.result.current.save());
    expect(without.calls).toEqual(['document']);
    expect(without.host.state.scene?.version).toBe(4);
  });

  it('문서 저장 실패는 host 의 문구로 남기고 바뀜을 둔다', async () => {
    const host = createFakeHost(
      {scene: SCENE},
      {
        useSaveDocument: () => ({
          mutate: () => {},
          mutateAsync: () => Promise.reject(new Error('offline')),
          isPending: false,
        }),
      }
    );
    const {result, editor} = await renderEditing(host);
    move(editor);

    await act(() => result.current.save());

    expect(result.current.saveError).toBe('offline');
    expect(editor.store.getState().dirty).toBe(true);
  });

  it('showError 의 문구는 다음 저장을 시작하면 걷힌다', async () => {
    const {result, editor} = await renderEditing();

    act(() => result.current.showError('모델을 지우지 못했다'));
    expect(result.current.saveError).toBe('모델을 지우지 못했다');

    move(editor);
    await act(() => result.current.save());
    expect(result.current.saveError).toBeNull();
  });
});

describe('useTwinSceneEditing — 충돌', () => {
  it('남이 먼저 저장했으면 서버 버전을 남기고, 덮어쓰기는 그 버전으로 다시 보낸다', async () => {
    const mutateAsync = vi
      .fn()
      .mockRejectedValueOnce(new FakeHostError('scene_conflict', {version: 7}))
      .mockResolvedValueOnce({version: 8});
    const host = createFakeHost(
      {scene: SCENE},
      {useSaveDocument: () => ({mutate: () => {}, mutateAsync, isPending: false})}
    );
    const onSaved = vi.fn();
    const {result, editor} = await renderEditing(host, {onSaved});
    move(editor);

    await act(() => result.current.save());
    expect(result.current.conflict).toEqual({version: 7});
    expect(result.current.saveError).toBeNull();
    expect(onSaved).not.toHaveBeenCalled();

    await act(() =>
      result.current.save({overVersion: result.current.conflict?.version})
    );

    expect(mutateAsync.mock.calls.map(([input]) => input.expectedVersion)).toEqual([
      3, 7,
    ]);
    expect(result.current.conflict).toBeNull();
    expect(onSaved).toHaveBeenCalledWith(expect.objectContaining({version: 8}));
  });

  it('충돌 뒤 다시 불러오면 내 변경을 버리고 host 의 씬을 싣는다', async () => {
    const host = createFakeHost(
      {scene: SCENE},
      {
        useSaveDocument: () => ({
          mutate: () => {},
          mutateAsync: () =>
            Promise.reject(new FakeHostError('scene_conflict', {version: 7})),
          isPending: false,
        }),
      }
    );
    const {result, editor} = await renderEditing(host);
    move(editor);
    await act(() => result.current.save());

    await act(() => result.current.reloadAfterConflict());

    expect(result.current.conflict).toBeNull();
    expect(editor.store.getState().nodes[0].position).toEqual([0, 0, 0]);
    expect(editor.store.getState().dirty).toBe(false);
    expect(parseTwinDocument(host.state.scene?.document)).toHaveLength(2);
  });
});
