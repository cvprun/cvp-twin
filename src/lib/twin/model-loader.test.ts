import {beforeEach, describe, expect, it, vi} from 'vitest';

import {clearTwinModelCache, loadTwinModel} from '@/lib/twin/model-loader';

const h = vi.hoisted(() => ({
  fetch: vi.fn(),
  parseAsync: vi.fn(),
  setMeshoptDecoder: vi.fn(),
}));

vi.mock('three/addons/loaders/GLTFLoader.js', () => ({
  GLTFLoader: class {
    parseAsync = h.parseAsync;
    setMeshoptDecoder = h.setMeshoptDecoder;
  },
}));

vi.mock('three/addons/libs/meshopt_decoder.module.js', () => ({
  MeshoptDecoder: {name: 'meshopt'},
}));

vi.stubGlobal('fetch', h.fetch);

const PROJECT = 'p1';
const KEY = '11111111-1111-1111-1111-111111111111';

/** host 의 `modelContentUrl` 이 내는 주소 흉내. */
function modelUrl(project: string, modelId: string): string {
  return `/models/${project}/${modelId}`;
}

/** GLB 헤더 12바이트 + JSON 청크 흉내. `hasExtension` 은 12바이트 뒤를 훑는다. */
function glbBytes(json: string): ArrayBuffer {
  const body = new TextEncoder().encode(json);
  const buffer = new ArrayBuffer(12 + body.byteLength);
  new Uint8Array(buffer).set(body, 12);
  return buffer;
}

function sceneStub() {
  return {name: 'scene', traverse: () => {}} as never;
}

beforeEach(() => {
  clearTwinModelCache();
  h.fetch.mockReset();
  h.parseAsync.mockReset();
  h.setMeshoptDecoder.mockReset();
  h.parseAsync.mockResolvedValue({scene: sceneStub()});
  h.fetch.mockResolvedValue({ok: true, arrayBuffer: async () => glbBytes('{}')});
});

describe('loadTwinModel', () => {
  it('host 가 준 주소에서 받아 온다', async () => {
    const loaded = await loadTwinModel(modelUrl(PROJECT, KEY));

    expect(loaded?.scene).toBeTruthy();
    expect(h.fetch).toHaveBeenCalledWith(modelUrl(PROJECT, KEY));
  });

  it('응답이 실패하면 null — 씬 전체가 중단되지 않는다', async () => {
    h.fetch.mockResolvedValue({ok: false, status: 404});

    expect(await loadTwinModel(modelUrl(PROJECT, KEY))).toBeNull();
  });

  it('파싱이 실패해도 null', async () => {
    h.parseAsync.mockRejectedValue(new Error('bad glb'));

    expect(await loadTwinModel(modelUrl(PROJECT, KEY))).toBeNull();
  });

  // 같은 모델을 놓은 노드가 스무 개면 첫 프레임에 스무 번의 왕복이 된다.
  it('같은 모델을 동시에 부르면 한 번만 받아 온다', async () => {
    const [a, b] = await Promise.all([
      loadTwinModel(modelUrl(PROJECT, KEY)),
      loadTwinModel(modelUrl(PROJECT, KEY)),
    ]);

    expect(h.fetch).toHaveBeenCalledTimes(1);
    expect(a).toBe(b);
  });

  it('두 번째 호출은 캐시에서 온다', async () => {
    const first = await loadTwinModel(modelUrl(PROJECT, KEY));
    const second = await loadTwinModel(modelUrl(PROJECT, KEY));

    expect(h.fetch).toHaveBeenCalledTimes(1);
    expect(second).toBe(first);
  });

  // 캐시는 주소로 찾는다.
  it('주소가 다르면 캐시를 공유하지 않는다', async () => {
    await loadTwinModel(modelUrl(PROJECT, KEY));
    await loadTwinModel(modelUrl('p2', KEY));

    expect(h.fetch).toHaveBeenCalledTimes(2);
  });

  it('meshopt 압축이면 디코더를 붙인다', async () => {
    h.fetch.mockResolvedValue({
      ok: true,
      arrayBuffer: async () =>
        glbBytes('{"extensionsUsed":["EXT_meshopt_compression"]}'),
    });

    await loadTwinModel(modelUrl(PROJECT, KEY));

    expect(h.setMeshoptDecoder).toHaveBeenCalledTimes(1);
  });

  it('압축이 없으면 디코더를 붙이지 않는다', async () => {
    await loadTwinModel(modelUrl(PROJECT, KEY));

    expect(h.setMeshoptDecoder).not.toHaveBeenCalled();
  });

  // 상한(16)을 넘기면 가장 오래 안 쓴 것부터 버린다 — 다시 부르면 왕복이 는다.
  it('상한을 넘으면 오래된 것부터 버린다', async () => {
    for (let i = 0; i < 17; i++) {
      await loadTwinModel(modelUrl(PROJECT, `Twin/models/abc/m${i}.glb`));
    }
    expect(h.fetch).toHaveBeenCalledTimes(17);

    await loadTwinModel(modelUrl(PROJECT, 'Twin/models/abc/m0.glb'));
    expect(h.fetch).toHaveBeenCalledTimes(18);

    await loadTwinModel(modelUrl(PROJECT, 'Twin/models/abc/m16.glb'));
    expect(h.fetch).toHaveBeenCalledTimes(18);
  });
});
