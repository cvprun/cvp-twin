import * as THREE from 'three';
import {afterEach, beforeEach, describe, expect, it, vi} from 'vitest';

// GLB 를 파싱하지 않는다. 파서는 받은 주소마다 메시 하나를 가진 장면을 돌려주고, 시험이 언제 실패할지 정한다.
const parser = vi.hoisted(() => ({
  fail: false,
  scenes: [] as unknown[],
}));
vi.mock('three/addons/loaders/GLTFLoader.js', async () => {
  const three = await import('three');
  return {
    GLTFLoader: class {
      setMeshoptDecoder() {}
      async parseAsync() {
        if (parser.fail) {
          throw new Error('broken glb');
        }
        const scene = new three.Group();
        scene.add(
          new three.Mesh(new three.BoxGeometry(), new three.MeshBasicMaterial())
        );
        parser.scenes.push(scene);
        return {scene};
      }
    },
  };
});

/** 모듈 수준의 캐시를 비운 새 모듈. */
async function freshLoader() {
  vi.resetModules();
  return import('@/lib/twin/asset-loader');
}

const fetchMock = vi.fn<(url: string) => Promise<Response>>();

function glbResponse(): Response {
  // 머리(12 바이트) 뒤에 JSON 청크 흉내. 압축 확장이 없다.
  return new Response(new Uint8Array(64).buffer, {status: 200});
}

beforeEach(() => {
  parser.fail = false;
  parser.scenes = [];
  fetchMock.mockReset();
  fetchMock.mockImplementation(async () => glbResponse());
  vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('loadTwinAsset', () => {
  it('두 번째부터는 캐시에서 같은 것을 준다', async () => {
    const {loadTwinAsset} = await freshLoader();

    const first = await loadTwinAsset('https://assets.test/a.glb');
    const second = await loadTwinAsset('https://assets.test/a.glb');

    expect(first).not.toBeNull();
    expect(second).toBe(first);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  // 같은 에셋 스무 대를 한 번에 놓으면 요청 스무 개가 아니라 하나가 간다.
  it('겹친 요청은 하나로 합친다', async () => {
    const {loadTwinAsset} = await freshLoader();

    const [a, b] = await Promise.all([
      loadTwinAsset('https://assets.test/a.glb'),
      loadTwinAsset('https://assets.test/a.glb'),
    ]);

    expect(a).toBe(b);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('응답이 실패하면 null 이고, 다음에 다시 받는다', async () => {
    const {loadTwinAsset} = await freshLoader();
    fetchMock.mockResolvedValueOnce(new Response(null, {status: 404}));

    expect(await loadTwinAsset('https://assets.test/a.glb')).toBeNull();
    expect(await loadTwinAsset('https://assets.test/a.glb')).not.toBeNull();
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('파싱이 실패하거나 받기가 던져도 null 이다', async () => {
    const {loadTwinAsset} = await freshLoader();
    parser.fail = true;
    expect(await loadTwinAsset('https://assets.test/a.glb')).toBeNull();

    parser.fail = false;
    fetchMock.mockRejectedValueOnce(new TypeError('offline'));
    expect(await loadTwinAsset('https://assets.test/b.glb')).toBeNull();
  });

  it('48개를 넘으면 가장 오래 안 쓴 것을 버리고 치운다', async () => {
    const {loadTwinAsset} = await freshLoader();
    const url = (index: number) => `https://assets.test/${index}.glb`;
    for (let index = 0; index < 48; index++) {
      await loadTwinAsset(url(index));
    }
    // 0 번을 다시 쓰면 가장 오래 안 쓴 것은 1 번이 된다.
    await loadTwinAsset(url(0));
    const oldest = parser.scenes[1] as THREE.Group;
    const dispose = vi.spyOn((oldest.children[0] as THREE.Mesh).geometry, 'dispose');

    await loadTwinAsset(url(48));
    expect(dispose).toHaveBeenCalled();
    expect(fetchMock).toHaveBeenCalledTimes(49);

    await loadTwinAsset(url(0));
    expect(fetchMock).toHaveBeenCalledTimes(49);
    await loadTwinAsset(url(1));
    expect(fetchMock).toHaveBeenCalledTimes(50);
  });
});

describe('hasExtension', () => {
  it('GLB 의 JSON 청크에서 확장 이름을 찾는다', async () => {
    const {hasExtension} = await freshLoader();
    const json = new TextEncoder().encode(
      '{"extensionsUsed":["EXT_meshopt_compression"]}'
    );
    const buffer = new Uint8Array(12 + 8 + json.length);
    buffer.set(json, 20);

    expect(hasExtension(buffer.buffer, 'EXT_meshopt_compression')).toBe(true);
    expect(hasExtension(buffer.buffer, 'KHR_draco_mesh_compression')).toBe(false);
  });
});
