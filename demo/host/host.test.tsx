import {act, renderHook} from '@testing-library/react';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {TwinHostProvider, useTwinModelUrls} from '@cvprun/twin';
import {createTwinNode, serializeTwinDocument} from '@cvprun/twin/core';
import {twinHostContract} from '@cvprun/twin/testing';

import {addModel, newScene, openTwinFile, placedModelIds} from '~/host/actions';
import {createDemoHost} from '~/host/host';
import {createStore, EMPTY_STATE, SCENE_ID, type DemoState} from '~/host/store';
import {modelIdOf} from '~/intake/model-id';

let urls = 0;
beforeEach(() => {
  urls = 0;
  vi.spyOn(URL, 'createObjectURL').mockImplementation(() => `blob:demo/${++urls}`);
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

function setup() {
  const store = createStore<DemoState>(EMPTY_STATE);
  newScene(store, '조립 라인');
  return {store, host: createDemoHost(store)};
}

const BINDING = {
  nodeId: 'belt-1',
  slot: 'speed',
  kind: 'value' as const,
  key: 'belt-1.speed',
  target: {initial: 1},
  rules: {},
};

describe('데모 host — 포트의 적합성 건', () => {
  const cases = twinHostContract({
    create: () => ({host: setup().host, sceneId: SCENE_ID}),
    harness: {renderHook, act},
  });

  it.each(cases)('$name', ({run}) => run());
});

describe('데모 host', () => {
  it('새 씬은 빈 문서의 씬 하나이고 바뀜이 없다', () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.useScene(SCENE_ID));

    expect(result.current.data?.name).toBe('조립 라인');
    expect(result.current.data?.document.nodes).toEqual([]);
    expect(store.getState().dirtySinceExport).toBe(false);
  });

  it('없는 씬 id 는 null 이다(읽기 실패가 아니다)', () => {
    const {host} = setup();
    const {result} = renderHook(() => host.useScene('other'));

    expect(result.current.data).toBeNull();
    expect(result.current.isError).toBe(false);
  });

  it('문서를 저장하면 버전이 오르고 내보낼 바뀜이 생긴다. 읽은 버전이 아니면 충돌이다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.useSaveDocument());
    const document = serializeTwinDocument([
      createTwinNode({kind: 'primitive', primitive: 'box', params: {}}, {id: 'n1'}),
    ]);

    const saved = await result.current.mutateAsync({
      sceneId: SCENE_ID,
      expectedVersion: 1,
      document,
    });

    expect(saved).toEqual({version: 2});
    expect(store.getState().scene?.document).toEqual(document);
    expect(store.getState().dirtySinceExport).toBe(true);

    const stale = result.current.mutateAsync({
      sceneId: SCENE_ID,
      expectedVersion: 1,
      document,
    });
    await expect(stale).rejects.toThrow('scene_conflict');
    expect(host.saveConflict(await stale.catch(error => error))).toEqual({version: 2});
    expect(host.saveConflict(new Error('x'))).toBeNull();
  });

  it('바인딩을 통째로 바꾸고 id 를 새로 매긴다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.useReplaceBindings());

    const saved = await result.current.mutateAsync({
      sceneId: SCENE_ID,
      bindings: [BINDING],
    });

    expect(saved).toHaveLength(1);
    expect(saved[0].id).toEqual(expect.any(String));
    expect(store.getState().scene?.bindings).toEqual(saved);
  });

  it('겹친 (노드, 채널)의 바인딩은 통째로 거절하고 씬을 그대로 둔다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.useReplaceBindings());

    const failure = await result.current
      .mutateAsync({
        sceneId: SCENE_ID,
        bindings: [BINDING, {...BINDING, key: 'belt-1.rate'}],
      })
      .catch((error: unknown) => error);

    expect(host.errorText(failure)).toBe(
      '데이터 연결이 겹치거나 형식에 맞지 않습니다.'
    );
    expect(store.getState().scene?.bindings).toEqual([]);
  });

  it('값을 쓰면 답이 풀릴 때 읽기에 보이고, null 은 처음 값으로 되돌린다', async () => {
    const {host} = setup();
    const {result} = renderHook(() => host.useValues(SCENE_ID, {enabled: true}));
    const before = result.current.data;

    let outcome: unknown;
    await act(async () => {
      outcome = await host.writeValues(SCENE_ID, {'belt-1.speed': 1.6});
    });
    expect(outcome).toEqual({rejected: []});
    expect(result.current.data?.values['belt-1.speed']?.value).toBe(1.6);
    expect(result.current.data).not.toBe(before);

    await act(async () => {
      await host.writeValues(SCENE_ID, {'belt-1.speed': null});
    });
    expect(result.current.data?.values).toEqual({});
  });

  it('값 읽기는 값이 그대로면 같은 객체다', () => {
    const {host} = setup();
    const {result, rerender} = renderHook(() =>
      host.useValues(SCENE_ID, {enabled: true})
    );
    const first = result.current.data;
    rerender();
    expect(result.current.data).toBe(first);
  });

  it('값 바인딩이 없으면(enabled 거짓) 값을 내지 않는다', () => {
    const {host} = setup();
    const {result} = renderHook(() => host.useValues(SCENE_ID, {enabled: false}));
    expect(result.current.data).toBeUndefined();
  });

  it('모델 id 는 파일 내용의 SHA-256 앞부분이고, 같은 파일을 다시 더하면 같은 행이다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.models!.useImportModel());
    const file = new File(['glb bytes'], 'press.glb');
    const input = {file, name: 'press', triangleCount: 12, bbox: {w: 1, h: 2, d: 3}};

    const first = await result.current.mutateAsync(input);
    const again = await result.current.mutateAsync({
      ...input,
      file: new File(['glb bytes'], 'copy.glb'),
    });

    expect(first.id).toBe(await modelIdOf(file));
    expect(first.id).toMatch(/^[0-9a-f]{32}$/);
    expect(again).toBe(first);
    expect(store.getState().models).toHaveLength(1);
    expect(host.modelContentUrl({modelId: first.id, key: 'press.glb'})).toBe(
      'blob:demo/1'
    );
    expect(host.modelContentUrl({modelId: 'missing', key: 'x.glb'})).toBeNull();
  });

  it('자리 표시였던 모델의 파일을 더하면 캔버스에 넘길 주소 함수가 바뀌고 그 주소를 낸다', () => {
    // 내보낸 씬을 다시 열면 모델 노드는 파일 없이 자리 표시로 남는다. 뷰어든 편집기든 그 GLB 를 놓으면 채워져야
    // 한다. 그러려면 목록이 바뀔 때 주소 함수가 새것이어야 하므로 이 host 는 `stableContentUrl` 을 알리지 않는다.
    const {store, host} = setup();
    const {result} = renderHook(() => useTwinModelUrls(), {
      wrapper: ({children}) => (
        <TwinHostProvider host={host}>{children}</TwinHostProvider>
      ),
    });
    const before = result.current.modelContentUrl;
    expect(before({modelId: 'press-id', key: 'press.glb'})).toBeNull();

    act(() => {
      addModel(store, {
        id: 'press-id',
        file: new File(['glb bytes'], 'press.glb'),
        name: 'press',
        triangleCount: 12,
        bbox: {w: 1, h: 2, d: 3},
      });
    });

    expect(host.models?.stableContentUrl).toBeUndefined();
    expect(result.current.modelContentUrl).not.toBe(before);
    expect(
      result.current.modelContentUrl({modelId: 'press-id', key: 'press.glb'})
    ).toBe('blob:demo/1');
  });

  it('씬에 놓인 모델은 force 없이 지우지 못하고, 지우면 주소를 놓는다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => ({
      add: host.models!.useImportModel(),
      remove: host.models!.useDeleteModel(),
      save: host.useSaveDocument(),
    }));
    const model = await result.current.add.mutateAsync({
      file: new File(['glb'], 'press.glb'),
      name: 'press',
      triangleCount: 1,
      bbox: {},
    });
    await result.current.save.mutateAsync({
      sceneId: SCENE_ID,
      expectedVersion: 1,
      document: serializeTwinDocument([
        createTwinNode({kind: 'model', modelId: model.id, key: 'press.glb'}, {id: 'm'}),
      ]),
    });

    const blocked = await result.current.remove
      .mutateAsync({modelId: model.id})
      .catch(error => error);
    expect(host.models!.modelInUse(blocked)).toEqual({scenes: 1});

    await result.current.remove.mutateAsync({modelId: model.id, force: true});
    expect(store.getState().models).toEqual([]);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:demo/1');
    // 노드는 남아 자리 표시가 된다.
    expect(placedModelIds(store.getState()).has(model.id)).toBe(true);
  });

  it('화면 그림을 더하고 지우면 건 씬 수를 돌려준다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => ({
      upload: host.screenImages!.useUploadScreenImage(),
      remove: host.screenImages!.useDeleteScreenImage(),
      bind: host.useReplaceBindings(),
    }));
    const image = await result.current.upload.mutateAsync({
      file: new Blob(['png'], {type: 'image/png'}),
      name: 'board',
      width: 640,
      height: 360,
    });
    expect(host.screenImages!.imageUrl(image.id)).toBe('blob:demo/1');
    await result.current.bind.mutateAsync({
      sceneId: SCENE_ID,
      bindings: [
        {
          nodeId: 'panel',
          slot: 'screen',
          kind: 'screen_image',
          target: {imageId: image.id},
          rules: {},
        },
      ],
    });

    expect(await result.current.remove.mutateAsync(image.id)).toEqual({
      referencing_scenes: 1,
    });
    expect(store.getState().screenImages).toEqual([]);
    expect(host.screenImages!.imageUrl(image.id)).toBeNull();
  });

  it('화면 그림 목록은 읽기를 꺼 두면 내지 않는다', async () => {
    const {host} = setup();
    const {result} = renderHook(() => ({
      upload: host.screenImages!.useUploadScreenImage(),
      off: host.screenImages!.useScreenImages({enabled: false}),
      on: host.screenImages!.useScreenImages(),
    }));
    await act(async () => {
      await result.current.upload.mutateAsync({
        file: new Blob(['png'], {type: 'image/png'}),
        name: 'board',
        width: 640,
        height: 360,
      });
    });

    expect(result.current.off).toEqual({data: undefined, isLoading: false});
    expect(result.current.on.data).toHaveLength(1);
  });

  it('시나리오를 만들고 고치고 지운다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => ({
      list: host.scenarios!.useScenarios(SCENE_ID),
      create: host.scenarios!.useCreateScenario(SCENE_ID),
      update: host.scenarios!.useUpdateScenario(SCENE_ID),
      remove: host.scenarios!.useDeleteScenario(SCENE_ID),
    }));
    const spec = {
      version: 1 as const,
      durationMs: 1000,
      seed: 1,
      initial: {},
      events: [],
    };

    const created = await act(() =>
      result.current.create.mutateAsync({name: '야간', spec})
    );
    expect(result.current.list.data).toEqual([created]);

    await act(() =>
      result.current.update.mutateAsync({scenarioId: created.id, input: {name: '주간'}})
    );
    expect(result.current.list.data?.[0].name).toBe('주간');

    await act(() => result.current.remove.mutateAsync(created.id));
    expect(store.getState().scenarios).toEqual([]);
  });

  it('녹화 조각을 번호대로 두고 읽으며, 건너뛴 번호는 거절한다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.recordings!.useCreateRecording(SCENE_ID));
    const recording = await result.current.mutateAsync('오전');
    const sample = {t: 0, v: {'belt-1.speed': 1}};

    await host.recordings!.putSegment(recording.id, 0, [sample]);
    await host.recordings!.putSegment(recording.id, 0, [sample]);
    await expect(
      host.recordings!.putSegment(recording.id, 2, [sample])
    ).rejects.toThrow('segment_out_of_order');
    await host.recordings!.finalize(recording.id);

    expect(await host.recordings!.getSegment(recording.id, 0)).toEqual([sample]);
    expect(await host.recordings!.getSegment(recording.id, 1)).toBeNull();
    expect(store.getState().recordings[0]).toMatchObject({
      segment_count: 1,
      ended_at: expect.any(String),
    });
  });

  it('씬 파일을 열면 앞의 모델 주소를 놓고 화면을 다시 그리게 한다', async () => {
    const {store, host} = setup();
    const {result} = renderHook(() => host.models!.useImportModel());
    await result.current.mutateAsync({
      file: new File(['glb'], 'a.glb'),
      name: 'a',
      triangleCount: 1,
      bbox: {},
    });
    const revision = store.getState().revision;

    openTwinFile(store, {
      format: 'cvp-twin',
      version: 1,
      name: '열린 씬',
      document: serializeTwinDocument([]),
      bindings: [BINDING],
      channels: {'belt-1.speed': 1.2},
      scenarios: [],
    });

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:demo/1');
    expect(store.getState()).toMatchObject({
      models: [],
      revision: revision + 1,
      dirtySinceExport: false,
    });
    expect(store.getState().values['belt-1.speed']?.value).toBe(1.2);
    expect(store.getState().scene?.bindings[0]).toMatchObject({
      ...BINDING,
      id: expect.any(String),
    });
  });

  it('host 오류를 데모 문구로 적는다', () => {
    const {host} = setup();
    expect(host.errorText(new Error('boom'))).toBe('boom');
  });
});
