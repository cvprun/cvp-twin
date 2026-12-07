/**
 * host 가 올린 GLB 로더.
 *
 * `asset-loader.ts`(전역 카탈로그)와 형제다. 계약이 같아 보이지만 하나로 합치지
 * 않은 이유는 **캐시 키와 상한이 다르기** 때문이다. 카탈로그 에셋은 slug 하나가
 * 전역이고 작아서 48개를 들고 있어도 되지만, 프로젝트 모델은 프로젝트마다 다른
 * 키를 쓰고 한 장이 수십 MB 다 — 같은 LRU 에 섞으면 모델 몇 개가 카탈로그 전부를
 * 밀어낸다.
 *
 * 같은 출처의 쿠키 세션으로 받고, 직접 fetch 해서 ArrayBuffer 를 parse 로 넘기는 것도 같다.
 */
import {disposeObject, hasExtension, type LoadedAsset} from '@/lib/twin/asset-loader';

/**
 * 캐시 상한. 카탈로그(48)보다 훨씬 작다 — 모델 한 장이 수십 MB 라 같은 수를 들고
 * 있으면 탭이 GPU 메모리 부족으로 비정상 종료된다.
 */
const MAX_CACHED = 16;

const cache = new Map<string, LoadedAsset>();
const inflight = new Map<string, Promise<LoadedAsset | null>>();

function touch(id: string, entry: LoadedAsset): void {
  cache.delete(id);
  cache.set(id, entry);
  if (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      const dropped = cache.get(oldest);
      cache.delete(oldest);
      disposeObject(dropped?.scene);
    }
  }
}

/**
 * 올린 모델을 가져온다. 주소는 host 의 `modelContentUrl({modelId, key})` 가 정하고 캐시도 주소로 찾는다
 * (twin.cvp.run 은 프로젝트 · 모델 id 로 Worker 경로를 만들었다). 실패하면 null — 모델 하나를 못 받았다고 씬
 * 전체가 표시되지 않으면, 어느 노드가 문제인지도 알 수 없게 된다.
 */
export async function loadTwinModel(url: string): Promise<LoadedAsset | null> {
  const id = url;

  const cached = cache.get(id);
  if (cached) {
    touch(id, cached);
    return cached;
  }

  const pending = inflight.get(id);
  if (pending) {
    return pending;
  }

  const promise = (async (): Promise<LoadedAsset | null> => {
    try {
      const response = await fetch(url);
      if (!response.ok) {
        return null;
      }
      const buffer = await response.arrayBuffer();

      const {GLTFLoader} = await import('three/addons/loaders/GLTFLoader.js');
      const loader = new GLTFLoader();

      // 카탈로그와 같은 정책 — meshopt 만 지원한다. Draco 는 디코더 WASM 을 어딘가
      // 배포해야 해서, 임포트 단계(`model-import.ts`)가 아예 거부한다.
      if (hasExtension(buffer, 'EXT_meshopt_compression')) {
        const {MeshoptDecoder} =
          await import('three/addons/libs/meshopt_decoder.module.js');
        loader.setMeshoptDecoder(MeshoptDecoder);
      }

      const gltf = await loader.parseAsync(buffer, '');
      const entry: LoadedAsset = {scene: gltf.scene};
      touch(id, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inflight.delete(id);
    }
  })();

  inflight.set(id, promise);
  return promise;
}

/** 테스트와 씬 전환에서 캐시를 비운다. */
export function clearTwinModelCache(): void {
  for (const entry of cache.values()) {
    disposeObject(entry.scene);
  }
  cache.clear();
  inflight.clear();
}
