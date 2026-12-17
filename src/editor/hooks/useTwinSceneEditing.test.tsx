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

/** `belt-1` 을 x 자리로 끌어 옮긴다. */
function moveTo(editor: TwinEditor, x: number) {
  act(() => {
    editor.actions.beginTransform();
    editor.actions.commitTransform('belt-1', {
      position: [x, 0, 0],
      rotation: [0, 0, 0],
      scale: [1, 1, 1],
    });
  });
}

/** host 에 저장된 `belt-1` 의 x 자리. */
function savedX(host: FakeTwinHost) {
  return parseTwinDocument(host.state.scene?.document)[0].position[0];
}

/** 붙든 요청이 풀린 뒤의 단계가 다음 요청을 보낼 때까지 기다린다. */
const nextStage = () => new Promise<void>(resolve => setTimeout(resolve, 0));

/**
 * 저장의 세 요청을 부른 차례로 남긴다. 요청은 host 의 것을 그대로 지나므로 `hold` · `release` 가 단계마다 붙든다
 * (`recordingHost` 는 썸네일을 자기 것으로 바꿔 붙들리지 않는다).
 */
function steppedHost() {
  const calls: string[] = [];
  const host = createFakeHost({scene: SCENE});
  const save = host.useSaveDocument;
  const replace = host.useReplaceBindings;
  const thumbnail = host.thumbnail!.save;
  Object.assign(host, {
    useSaveDocument: () => {
      const mutation = save();
      return {
        ...mutation,
        mutateAsync: (input: Parameters<typeof mutation.mutateAsync>[0]) => {
          calls.push('document');
          return mutation.mutateAsync(input);
        },
      };
    },
    useReplaceBindings: () => {
      const mutation = replace();
      return {
        ...mutation,
        mutateAsync: (input: Parameters<typeof mutation.mutateAsync>[0]) => {
          calls.push('bindings');
          return mutation.mutateAsync(input);
        },
      };
    },
    thumbnail: {
      save: (sceneId: string, dataUrl: string) => {
        calls.push('thumbnail');
        return thumbnail(sceneId, dataUrl);
      },
    },
  } satisfies Partial<TwinHost>);
  return {host, calls};
}

const SECOND_BINDING = {
  ...BINDING_INPUT,
  slot: 'speed',
  key: 'lamp-1.speed',
} as TwinBindingInput;
const THIRD_BINDING = {
  ...BINDING_INPUT,
  slot: 'level',
  key: 'lamp-1.level',
} as TwinBindingInput;

describe('useTwinSceneEditing — 저장이 도는 동안', () => {
  it('옮긴 노드는 끝난 뒤에도 바뀐 것으로 남고, 다음 저장이 그 이동을 보낸다', async () => {
    const {result, editor, host} = await renderEditing();
    moveTo(editor, 5);

    host.hold();
    let saving = Promise.resolve();
    act(() => {
      saving = result.current.save();
    });
    moveTo(editor, 9);
    await act(async () => {
      host.release();
      await saving;
    });

    // 보낸 것은 x=5 다. 그 뒤의 이동은 아직 저장되지 않았다.
    expect(savedX(host)).toBe(5);
    expect(editor.store.getState().dirty).toBe(true);

    await act(() => result.current.save());
    expect(savedX(host)).toBe(9);
    expect(editor.store.getState().dirty).toBe(false);
  });

  it('옮겼다가 되돌려 보낸 것과 같아지면 바뀜이 걷힌다', async () => {
    const {result, editor, host} = await renderEditing();
    moveTo(editor, 5);

    host.hold();
    let saving = Promise.resolve();
    act(() => {
      saving = result.current.save();
    });
    moveTo(editor, 9);
    act(() => editor.history.undo());
    await act(async () => {
      host.release();
      await saving;
    });

    expect(editor.store.getState().nodes[0].position).toEqual([5, 0, 0]);
    expect(editor.store.getState().dirty).toBe(false);
  });

  it('더한 데이터 연결은 저장된 목록으로 덮이지 않고 바뀐 것으로 남는다', async () => {
    const {result, editor, host} = await renderEditing();
    act(() =>
      editor.actions.setBindings([...editor.store.getState().bindings, SECOND_BINDING])
    );

    host.hold();
    let saving = Promise.resolve();
    act(() => {
      saving = result.current.save();
    });
    act(() =>
      editor.actions.setBindings([...editor.store.getState().bindings, THIRD_BINDING])
    );
    await act(async () => {
      host.release();
      await saving;
    });

    expect(host.state.scene?.bindings).toHaveLength(2);
    expect(editor.store.getState().bindings).toHaveLength(3);
    expect(editor.store.getState().bindingsDirty).toBe(true);

    await act(() => result.current.save());
    expect(host.state.scene?.bindings).toHaveLength(3);
    expect(editor.store.getState().bindingsDirty).toBe(false);
  });

  it('데이터 연결이 그대로였던 저장도 그사이에 더한 연결을 저장된 것으로 치지 않는다', async () => {
    const {result, editor, host} = await renderEditing();
    moveTo(editor, 5);

    host.hold();
    let saving = Promise.resolve();
    act(() => {
      saving = result.current.save();
    });
    act(() =>
      editor.actions.setBindings([...editor.store.getState().bindings, SECOND_BINDING])
    );
    await act(async () => {
      host.release();
      await saving;
    });

    expect(host.state.scene?.bindings).toHaveLength(1);
    expect(editor.store.getState().bindingsDirty).toBe(true);
  });

  it('문서 · 썸네일 · 바인딩의 어느 단계에서 다시 불러도 요청을 더 보내지 않고, 끝까지 저장 중이다', async () => {
    const {host, calls} = steppedHost();
    const {result, editor} = await renderEditing(host, {
      canvasRef: canvasWith(() => 'data:image/webp;base64,AA=='),
    });
    moveTo(editor, 5);
    act(() =>
      editor.actions.setBindings([...editor.store.getState().bindings, SECOND_BINDING])
    );

    host.hold();
    let saving = Promise.resolve();
    act(() => {
      saving = result.current.save();
    });
    expect(calls).toEqual(['document']);
    expect(result.current.saving).toBe(true);
    act(() => void result.current.save());
    expect(calls).toEqual(['document']);

    await act(async () => {
      host.release();
      host.hold();
      await nextStage();
    });
    expect(calls).toEqual(['document', 'thumbnail']);
    expect(result.current.saving).toBe(true);
    act(() => void result.current.save());
    expect(calls).toEqual(['document', 'thumbnail']);

    await act(async () => {
      host.release();
      host.hold();
      await nextStage();
    });
    expect(calls).toEqual(['document', 'thumbnail', 'bindings']);
    expect(result.current.saving).toBe(true);
    act(() => void result.current.save());
    expect(calls).toEqual(['document', 'thumbnail', 'bindings']);

    await act(async () => {
      host.release();
      await saving;
    });
    expect(result.current.saving).toBe(false);
    expect(host.state.scene?.version).toBe(4);
    expect(host.state.scene?.bindings).toHaveLength(2);
  });

  it('검사에서 막힌 저장은 저장 중으로 남지 않는다', async () => {
    const {result, editor} = await renderEditing();
    act(() => editor.actions.setBindings([{...BINDING, target: {}} as TwinBinding]));

    await act(() => result.current.save());

    expect(result.current.saving).toBe(false);
    act(() => editor.actions.setBindings([BINDING_INPUT, SECOND_BINDING]));
    await act(() => result.current.save());
    expect(result.current.saveError).toBeNull();
  });
});

describe('useTwinSceneEditing — 기대 버전', () => {
  /** 문서 저장의 요청을 적고 버전을 하나씩 올려 답하는 host. `useScene` 의 버전은 3 에 머문다. */
  function countingVersions(overrides: Partial<TwinHost> = {}) {
    const expected: number[] = [];
    let version = SCENE.version;
    const host = createFakeHost(
      {scene: SCENE},
      {
        useSaveDocument: () => ({
          mutate: () => {},
          mutateAsync: async ({expectedVersion}) => {
            expected.push(expectedVersion);
            version += 1;
            return {version};
          },
          isPending: false,
        }),
        ...overrides,
      }
    );
    return {host, expected};
  }

  it('host 의 씬이 남의 저장으로 앞서가도 세션이 읽은 버전을 보내 충돌이 난다', async () => {
    const host = createFakeHost({scene: SCENE});
    const {result, editor} = await renderEditing(host);
    const other = renderHook(() => host.useSaveDocument());
    moveTo(editor, 5);

    // 남이 저장했고, host 가 뒤에서 씬을 다시 읽어 `useScene` 의 버전이 올랐다. 세션의 문서는 버전 3 의 것이다.
    await act(async () => {
      await other.result.current.mutateAsync({
        sceneId: 'scene-1',
        expectedVersion: 3,
        document: {version: 2, units: 'meter', nodes: [NODES[1]]},
      });
    });
    expect(result.current.scene?.version).toBe(4);

    await act(() => result.current.save());

    expect(result.current.conflict).toEqual({version: 4});
    expect(parseTwinDocument(host.state.scene?.document)).toHaveLength(1);
    expect(editor.store.getState().dirty).toBe(true);
  });

  it('host 가 저장 뒤 useScene 의 버전을 올리지 않아도 다음 저장은 받은 버전을 보낸다', async () => {
    const {host, expected} = countingVersions();
    const {result, editor} = await renderEditing(host);

    moveTo(editor, 5);
    await act(() => result.current.save());
    moveTo(editor, 9);
    await act(() => result.current.save());

    expect(result.current.scene?.version).toBe(3);
    expect(expected).toEqual([3, 4]);
    expect(result.current.conflict).toBeNull();
  });

  it('문서 뒤의 바인딩 저장이 실패해도 다음 저장은 방금 받은 버전을 보낸다', async () => {
    const replace = vi
      .fn()
      .mockRejectedValueOnce(new Error('offline'))
      .mockImplementation(async ({bindings}) => bindings);
    const {host, expected} = countingVersions({
      useReplaceBindings: () => ({
        mutate: () => {},
        mutateAsync: replace,
        isPending: false,
      }),
    });
    const {result, editor} = await renderEditing(host);
    act(() => editor.actions.setBindings([BINDING_INPUT, SECOND_BINDING]));

    await act(() => result.current.save());
    expect(result.current.saveError).toBe('offline');
    expect(editor.store.getState().bindingsDirty).toBe(true);

    await act(() => result.current.save());
    expect(expected).toEqual([3, 4]);
    expect(result.current.saveError).toBeNull();
    expect(editor.store.getState().bindingsDirty).toBe(false);
  });

  it('덮어쓴 뒤의 저장은 덮어쓰기가 받은 버전에서 이어진다', async () => {
    const mutateAsync = vi
      .fn()
      .mockRejectedValueOnce(new FakeHostError('scene_conflict', {version: 7}))
      .mockResolvedValueOnce({version: 8})
      .mockResolvedValueOnce({version: 9});
    const host = createFakeHost(
      {scene: SCENE},
      {useSaveDocument: () => ({mutate: () => {}, mutateAsync, isPending: false})}
    );
    const {result, editor} = await renderEditing(host);

    moveTo(editor, 5);
    await act(() => result.current.save());
    await act(() =>
      result.current.save({overVersion: result.current.conflict?.version})
    );
    moveTo(editor, 9);
    await act(() => result.current.save());

    expect(mutateAsync.mock.calls.map(([input]) => input.expectedVersion)).toEqual([
      3, 7, 8,
    ]);
  });

  it('다시 불러온 뒤의 저장은 받은 씬의 버전에서 이어진다', async () => {
    const host = createFakeHost({scene: SCENE});
    const {result, editor} = await renderEditing(host);
    const other = renderHook(() => host.useSaveDocument());
    moveTo(editor, 5);
    await act(async () => {
      await other.result.current.mutateAsync({
        sceneId: 'scene-1',
        expectedVersion: 3,
        document: {version: 2, units: 'meter', nodes: NODES},
      });
    });
    await act(() => result.current.save());
    expect(result.current.conflict).toEqual({version: 4});

    await act(() => result.current.reloadAfterConflict());
    moveTo(editor, 9);
    await act(() => result.current.save());

    expect(result.current.conflict).toBeNull();
    expect(host.state.scene?.version).toBe(5);
    expect(savedX(host)).toBe(9);
  });
});
