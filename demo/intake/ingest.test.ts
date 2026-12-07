import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

import {createTwinNode, serializeTwinDocument} from '@cvprun/twin/core';

// GLB · 그림 검사는 브라우저의 디코더가 있어야 돈다(jsdom 에 없다). 판정만 대역으로 둔다.
const h = vi.hoisted(() => ({
  inspectGlb: vi.fn(),
  inspectScreenImage: vi.fn(),
}));
vi.mock('@cvprun/twin', () => ({
  inspectGlb: h.inspectGlb,
  inspectScreenImage: h.inspectScreenImage,
  modelImportOf: (
    file: File,
    inspection: {triangles: number; bbox: object},
    name?: string
  ) => ({
    file,
    name: name ?? file.name.replace(/\.glb$/i, ''),
    triangleCount: inspection.triangles,
    bbox: inspection.bbox,
  }),
}));

import {newScene, saveDocument} from '~/host/actions';
import {createStore, EMPTY_STATE, SCENE_ID, type DemoState} from '~/host/store';
import {
  addImages,
  kindOf,
  planDrop,
  readSceneFile,
  sortModels,
  withImageType,
} from '~/intake/ingest';
import {modelIdOf} from '~/intake/model-id';
import {TwinFileError} from '~/intake/twin-file';

beforeEach(() => {
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:demo/1');
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {});
  h.inspectGlb.mockResolvedValue({
    ok: true,
    reasons: [],
    warnings: [],
    bbox: {w: 2, h: 1, d: 1, minY: 0},
    triangles: 64,
    byteSize: 3,
  });
  h.inspectScreenImage.mockImplementation(async (file: File) =>
    file.name.startsWith('huge')
      ? {ok: false, reason: 'tooWide'}
      : {ok: true, name: file.name.replace(/\.\w+$/, ''), width: 640, height: 360}
  );
});
afterEach(() => {
  vi.restoreAllMocks();
});

const file = (name: string, content = 'x') => new File([content], name);

describe('놓은 파일 가르기', () => {
  it('확장자로 씬 · 모델 · 평면도 · 그림을 가른다', () => {
    expect(kindOf(file('line.twin.json'))).toBe('scene');
    expect(kindOf(file('line.JSON'))).toBe('scene');
    expect(kindOf(file('press.GLB'))).toBe('model');
    expect(kindOf(file('plan.dxf'))).toBe('floorplan');
    expect(kindOf(file('board.jpeg'))).toBe('image');
    expect(kindOf(file('board.webp'))).toBe('image');
    expect(kindOf(file('notes.txt'))).toBe('unknown');
    expect(kindOf(file('scene.gltf'))).toBe('unknown');
  });

  it('씬 파일은 첫 것만 열고 나머지와 모르는 형식은 건너뛴다', () => {
    const plan = planDrop([
      file('a.twin.json'),
      file('press.glb'),
      file('b.twin.json'),
      file('plan.dxf'),
      file('board.png'),
      file('notes.txt'),
    ]);

    expect(plan.scene?.name).toBe('a.twin.json');
    expect(plan.models.map(entry => entry.name)).toEqual(['press.glb']);
    expect(plan.floorplans.map(entry => entry.name)).toEqual(['plan.dxf']);
    expect(plan.images.map(entry => entry.name)).toEqual(['board.png']);
    expect(plan.skipped.map(entry => entry.name)).toEqual(['b.twin.json', 'notes.txt']);
  });

  it('씬 파일을 읽지 못하면 까닭을 던진다', async () => {
    await expect(readSceneFile(file('a.twin.json', '{nope'))).rejects.toEqual(
      new TwinFileError('json')
    );
  });
});

describe('파일 받기', () => {
  function sceneStore() {
    const store = createStore<DemoState>(EMPTY_STATE);
    newScene(store, '라인');
    return store;
  }

  it('그림은 화면 그림에 더하고, 검사에 걸린 것은 알린다', async () => {
    const store = sceneStore();
    const result = await addImages(store, [file('board.png'), file('huge.png')]);

    expect(result).toEqual({added: ['board.png'], rejected: ['huge.png']});
    expect(store.getState().screenImages).toMatchObject([
      {name: 'board', width: 640, height: 360},
    ]);
  });

  it('형식이 빈 그림은 확장자의 형식을 붙여 검사한다', async () => {
    const store = sceneStore();
    await addImages(store, [file('board.JPG')]);

    expect(h.inspectScreenImage.mock.calls[0][0]).toMatchObject({
      name: 'board.JPG',
      type: 'image/jpeg',
    });
    expect(withImageType(new File(['x'], 'a.webp', {type: 'image/webp'})).type).toBe(
      'image/webp'
    );
    expect(withImageType(file('notes.txt')).type).toBe('');
  });

  it('씬에 놓였는데 파일이 없는 모델이면 곧바로 채우고, 새 GLB 는 가져오기로 넘긴다', async () => {
    const store = sceneStore();
    const press = file('press.glb', 'press bytes');
    const pressId = await modelIdOf(press);
    saveDocument(store, {
      sceneId: SCENE_ID,
      expectedVersion: 1,
      document: serializeTwinDocument([
        createTwinNode({kind: 'model', modelId: pressId, key: 'press.glb'}, {id: 'p'}),
      ]),
    });
    const robot = file('robot.glb', 'robot bytes');

    const result = await sortModels(store, [press, robot]);

    expect(result).toEqual({restored: ['press.glb'], fresh: [robot], rejected: []});
    expect(store.getState().models).toMatchObject([
      {id: pressId, name: 'press', triangle_count: 64},
    ]);
    expect(store.getState().modelUrls[pressId]).toBe('blob:demo/1');

    // 이미 채운 모델을 다시 놓으면 가져오기로 넘긴다(같은 행으로 놓인다).
    expect((await sortModels(store, [press])).fresh).toEqual([press]);
  });

  it('채우려던 GLB 가 검사에 걸리면 알리고 더하지 않는다', async () => {
    const store = sceneStore();
    const press = file('press.glb', 'broken');
    saveDocument(store, {
      sceneId: SCENE_ID,
      expectedVersion: 1,
      document: serializeTwinDocument([
        createTwinNode(
          {kind: 'model', modelId: await modelIdOf(press), key: 'press.glb'},
          {id: 'p'}
        ),
      ]),
    });
    h.inspectGlb.mockResolvedValue({ok: false, reasons: ['parseFailed'], warnings: []});

    expect(await sortModels(store, [press])).toEqual({
      restored: [],
      fresh: [],
      rejected: ['press.glb'],
    });
    expect(store.getState().models).toEqual([]);
  });
});
