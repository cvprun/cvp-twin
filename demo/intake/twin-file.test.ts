import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {createTwinNode, serializeTwinDocument} from '@cvprun/twin/core';

import {
  addModel,
  addScreenImage,
  newScene,
  openTwinFile,
  replaceBindings,
  saveDocument,
  writeValues,
  createScenario,
} from '~/host/actions';
import {createStore, EMPTY_STATE, SCENE_ID, type DemoState} from '~/host/store';
import {
  buildTwinFile,
  filesLeftOut,
  twinFileName,
  type TwinFile,
} from '~/intake/export';
import {parseTwinFile, TwinFileError} from '~/intake/twin-file';

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:demo/1');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

const MODEL_ID = '0123456789abcdef0123456789abcdef';
const SPEC = {
  version: 1 as const,
  durationMs: 10_000,
  seed: 7,
  initial: {'belt-1::speed': 1},
  events: [
    {
      kind: 'ramp' as const,
      t: 0,
      key: 'belt-1::speed',
      from: 1,
      to: 2,
      durationMs: 5000,
    },
  ],
};

/** 노드 셋(파라메트릭 · 모델 · 화면) · 바인딩 둘 · 값 · 시나리오 하나의 씬. */
function filledStore() {
  const store = createStore<DemoState>(EMPTY_STATE);
  newScene(store, '조립 라인');
  saveDocument(store, {
    sceneId: SCENE_ID,
    expectedVersion: 1,
    document: serializeTwinDocument([
      createTwinNode(
        {kind: 'parametric', builderId: 'conveyor-belt', params: {length: 4}},
        {id: 'belt-1', name: '컨베이어'}
      ),
      createTwinNode(
        {kind: 'model', modelId: MODEL_ID, key: 'press.glb'},
        {id: 'press', name: '프레스'}
      ),
      createTwinNode(
        {kind: 'parametric', builderId: 'display-panel', params: {}},
        {id: 'panel', name: '현황판'}
      ),
    ]),
  });
  const image = addScreenImage(store, {
    file: new Blob(['png'], {type: 'image/png'}),
    name: '안내판',
    width: 640,
    height: 360,
  });
  replaceBindings(store, {
    sceneId: SCENE_ID,
    bindings: [
      {
        nodeId: 'belt-1',
        slot: 'speed',
        kind: 'value',
        key: 'belt-1.speed',
        target: {initial: 1, input: {kind: 'number', min: 0, max: 3, step: 0.1}},
        rules: {unit: 'm/s'},
      },
      {
        nodeId: 'panel',
        slot: 'screen',
        kind: 'screen_image',
        target: {imageId: image.id},
        rules: {},
      },
    ],
  });
  writeValues(store, {'belt-1.speed': 1.4});
  createScenario(store, {name: '가속', description: '천천히 올린다', spec: SPEC});
  return store;
}

describe('씬 파일', () => {
  it('내보낸 것을 다시 읽으면 같은 씬이다(노드 · 바인딩 · 값 · 시나리오)', () => {
    const exported = buildTwinFile(filledStore().getState())!;
    const read = parseTwinFile(JSON.stringify(exported));

    expect(read).toEqual(exported);
    expect(read.document.nodes).toHaveLength(3);
    expect(read.bindings).toHaveLength(2);
    expect(read.bindings[0]).not.toHaveProperty('id');
    expect(read.channels).toEqual({'belt-1.speed': 1.4});
    expect(read.scenarios).toEqual([
      {name: '가속', description: '천천히 올린다', spec: SPEC},
    ]);

    // 다시 연 씬에서 내보내도 같다.
    const reopened = createStore<DemoState>(EMPTY_STATE);
    openTwinFile(reopened, read);
    expect(buildTwinFile(reopened.getState())).toEqual(exported);
  });

  it('없는 모델의 노드는 그대로 읽혀 자리 표시로 남는다', () => {
    const read = parseTwinFile(JSON.stringify(buildTwinFile(filledStore().getState())));
    const store = createStore<DemoState>(EMPTY_STATE);
    openTwinFile(store, read);

    const press = store
      .getState()
      .scene!.document.nodes.find(node => (node as {id: string}).id === 'press');
    expect(press).toMatchObject({source: {kind: 'model', modelId: MODEL_ID}});
    expect(store.getState().models).toEqual([]);
    expect(store.getState().modelUrls).toEqual({});
  });

  it('JSON 이 아니면 json, 형식 표지가 없으면 format, 모르는 버전이면 version 으로 거절한다', () => {
    const base = buildTwinFile(filledStore().getState())!;
    const problem = (text: string) => {
      try {
        parseTwinFile(text);
      } catch (error) {
        return error instanceof TwinFileError ? error.problem : 'other';
      }
      return 'none';
    };

    expect(problem('{nope')).toBe('json');
    expect(problem(JSON.stringify({...base, format: 'other'}))).toBe('format');
    expect(problem('[]')).toBe('format');
    expect(problem(JSON.stringify({...base, version: 2}))).toBe('version');
  });

  it('내용이 틀리면 invalid 로 거절한다(깨진 바인딩 · 겹친 별칭 키 · 틀린 각본)', () => {
    const base = buildTwinFile(filledStore().getState())!;
    const invalid = (file: Partial<TwinFile> & Record<string, unknown>) =>
      expect(() => parseTwinFile(JSON.stringify({...base, ...file}))).toThrow(
        new TwinFileError('invalid')
      );

    invalid({bindings: [{nodeId: 'x', slot: 's', kind: 'nope', target: {}}] as never});
    invalid({bindings: [base.bindings[0], {...base.bindings[0], slot: 'other'}]});
    invalid({
      scenarios: [{name: 's', description: '', spec: {...SPEC, version: 9 as never}}],
    });
    invalid({channels: {'Bad Key': 1}});
    invalid({name: ''});
  });

  it('문서의 모르는 필드는 버리고 빠진 값은 채운다', () => {
    const base = buildTwinFile(filledStore().getState())!;
    const read = parseTwinFile(
      JSON.stringify({
        ...base,
        document: {
          version: 2,
          nodes: [{id: 'n', source: {kind: 'primitive', primitive: 'box'}, extra: 1}],
        },
      })
    );

    expect(read.document.nodes[0]).not.toHaveProperty('extra');
    expect(read.document.nodes[0]).toMatchObject({
      id: 'n',
      scale: [1, 1, 1],
      visible: true,
    });
  });

  it('내보내기에 들어가지 않는 파일(놓인 GLB · 건 그림)의 이름을 고른다', () => {
    const store = filledStore();
    expect(filesLeftOut(store.getState())).toEqual(['프레스', '안내판']);

    addModel(store, {
      id: MODEL_ID,
      file: new File(['glb'], 'press-v2.glb'),
      name: 'press',
      triangleCount: 1,
      bbox: {},
    });
    expect(filesLeftOut(store.getState())).toEqual(['press-v2.glb', '안내판']);
  });

  it('파일 이름에 쓸 수 없는 글자를 빼고 .twin.json 을 붙인다', () => {
    expect(twinFileName('라인 A/B: 1층')).toBe('라인 A B 1층.twin.json');
    expect(twinFileName('  ')).toBe('scene.twin.json');
  });

  it('씬이 없으면 내보낼 것이 없다', () => {
    expect(buildTwinFile(EMPTY_STATE)).toBeNull();
    expect(filesLeftOut(EMPTY_STATE)).toEqual([]);
  });
});
