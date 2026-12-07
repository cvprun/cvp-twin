/**
 * 카탈로그 GLB 로더.
 *
 * three 를 import 하지 않는다 — 호출자(3D 청크 안)가 주입한다. 캐시가 모듈 수준에
 * 사는 이유는 씬 하나가 같은 에셋을 수십 번 놓기 때문이다: 컨베이어 스무 대가
 * 각자 GLB 를 내려받으면 첫 프레임까지 스무 번의 왕복이 걸린다.
 *
 * 같은 출처의 쿠키 세션으로 받는다. `GLTFLoader.load(url)` 대신 직접 fetch 해서 ArrayBuffer 를 parse 로 넘기는
 * 이유는 압축 확장을 보고 디코더를 붙일지 정해야 해서다(아래 `hasExtension`).
 */
import type * as THREE from 'three';

export interface LoadedAsset {
  /** 원본 씬. 배치할 때마다 clone 해서 쓴다. */
  scene: THREE.Object3D;
}

/** 캐시 상한. 넘으면 가장 오래 안 쓴 것부터 버린다. */
const MAX_CACHED = 48;

const cache = new Map<string, LoadedAsset>();
const inflight = new Map<string, Promise<LoadedAsset | null>>();

function touch(url: string, entry: LoadedAsset): void {
  cache.delete(url);
  cache.set(url, entry);
  if (cache.size > MAX_CACHED) {
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) {
      const dropped = cache.get(oldest);
      cache.delete(oldest);
      disposeObject(dropped?.scene);
    }
  }
}

export function disposeObject(root: THREE.Object3D | undefined): void {
  root?.traverse(child => {
    const mesh = child as THREE.Mesh;
    mesh.geometry?.dispose?.();
    const material = mesh.material as THREE.Material | THREE.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach(item => item.dispose());
    } else {
      material?.dispose?.();
    }
  });
}

/**
 * 카탈로그 에셋의 GLB 를 가져온다. 주소는 host 의 `assetModelUrl(slug)` 가 정하고 캐시도 주소로 찾는다
 * (twin.cvp.run 은 slug 로 Worker 경로를 만들었다). 실패하면 null — 에셋 하나를 못 받았다고 씬 전체가
 * 표시되지 않으면, 어느 에셋이 문제인지도 알 수 없게 된다.
 *
 * three 를 인자로 받지 않는다. GLTFLoader 가 자기 몫의 three 를 들고 오고,
 * 이 모듈은 호출자(3D 청크 안)에서만 쓰이므로 주입할 이유가 없다 — 다만 타입은
 * three 의 것을 그대로 쓴다.
 */
export async function loadTwinAsset(url: string): Promise<LoadedAsset | null> {
  const cached = cache.get(url);
  if (cached) {
    touch(url, cached);
    return cached;
  }

  const pending = inflight.get(url);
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

      // 디코더는 필요한 파일을 만났을 때만 붙인다. 항상 붙이면 압축을 쓰지 않는
      // 카탈로그에서도 디코더가 로드 경로에 들어온다.
      //
      // meshopt 만 지원한다. Draco 는 별도 WASM 디코더 파일을 어딘가에 배포해야
      // 하는데(three 는 경로만 받는다), 외부 CDN 에 의존하면 오프라인·CSP 환경에서
      // 조용히 표시되지 않는 에셋이 생기고 자체 호스팅은 배포 절차가 하나 늘어난다.
      // meshopt 디코더는 three 번들 안에 있어 그 선택이 필요 없다 —
      // 인제스트 README 가 압축을 meshopt 로 안내하는 이유다.
      if (hasExtension(buffer, 'EXT_meshopt_compression')) {
        const {MeshoptDecoder} =
          await import('three/addons/libs/meshopt_decoder.module.js');
        loader.setMeshoptDecoder(MeshoptDecoder);
      }

      const gltf = await loader.parseAsync(buffer, '');
      const entry: LoadedAsset = {scene: gltf.scene};
      touch(url, entry);
      return entry;
    } catch {
      return null;
    } finally {
      inflight.delete(url);
    }
  })();

  inflight.set(url, promise);
  return promise;
}

/**
 * GLB 의 JSON 청크에서 확장 사용 여부만 훑는다. 파싱해 보고 실패하면 알 수 있지만,
 * 그때는 이미 디코더 없이 한 번 실패한 뒤라 사용자에게는 이유 없이 표시되지 않는 에셋이다.
 *
 * `model-loader.ts`(프로젝트가 올린 GLB)가 같은 판단을 해야 해서 export 한다 —
 * 두 벌로 두면 한쪽만 확장을 추가하는 날 그쪽 파일만 조용히 표시되지 않는다.
 */
export function hasExtension(buffer: ArrayBuffer, name: string): boolean {
  const bytes = new Uint8Array(buffer, 12, Math.min(buffer.byteLength - 12, 1 << 16));
  const text = new TextDecoder('utf-8', {fatal: false}).decode(bytes);
  return text.includes(name);
}
