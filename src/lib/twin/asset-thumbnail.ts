/**
 * 에셋 카탈로그 썸네일 렌더러.
 *
 * 에셋 브라우저가 카드마다 3D 를 렌더링하면 수십 개짜리 그리드가 첫 화면부터 멈춘다.
 * 그래서 한 번 구워 R2 에 두고, 이후에는 `<img>` 한 줄로 끝낸다. 구워서 올리는 일은
 * **관리자 화면만** 한다 — 워커(workerd)에는 canvas 도 WebGL 도 없어서
 * 서버가 그릴 방법이 없다.
 *
 * 구워 둔 것이 없는 파라메트릭 에셋은 사용자 브라우저가 같은 세션으로 한 번 그려
 * 메모리에 둔다(`asset-thumbnail-cache.ts`). 화면에 들어온 카드만 한 장씩 굽고
 * 올리지 않는다 — 카드마다 3D 를 렌더링하는 것과는 다르다.
 *
 * 순수 계층과 WebGL 계층을 파일 안에서 가른다. 위쪽(카메라 프레이밍·대상 선정)은
 * three 없이 동작하는 순수 함수라 단위 테스트가 닿고, 아래쪽은 jsdom 에 WebGL 이
 * 없어 수동 검증 몫이다.
 */
import {loadTwinAsset} from '@/lib/twin/asset-loader';
import {
  buildParametric,
  defaultParams,
  getParametricBuilder,
} from '@/lib/twin/parametric';
import {
  materialOrder,
  parametricMaterial,
  toBufferGeometry,
} from '@/lib/twin/parametric/geometry';
import {THUMBNAIL_STYLE} from '@/lib/twin/thumbnail-style';
import type {TwinAsset, TwinAssetBBox} from '@/types/twin';

import type * as TThree from 'three';

// --- 순수 계층 ---------------------------------------------------------------

// 그림을 정하는 수는 `thumbnail-style.ts` 에 모여 있다. 여기서는 그 값을 읽기만 하고 수를 글자로 적지 않는다.

/** 출력 한 변(px) · WebP 품질 · 형식. 구운 그림을 올리는 쪽이 쓴다. */
export const THUMBNAIL_SIZE = THUMBNAIL_STYLE.size;
export const THUMBNAIL_QUALITY = THUMBNAIL_STYLE.quality;
export const THUMBNAIL_MIME = THUMBNAIL_STYLE.mime;

const DEG2RAD = Math.PI / 180;

export interface ThumbnailCamera {
  /** 대상 **중심 기준** 카메라 위치. 호출자가 실제 중심에 더해 쓴다. */
  offset: readonly [number, number, number];
  /** 중심까지의 거리. `offset` 의 길이와 같다 — 테스트가 읽기 편하라고 함께 준다. */
  distance: number;
  fov: number;
}

/**
 * 발자국에서 카메라를 정한다.
 *
 * 방위 45° · 고도 30° 의 3/4 뷰로 고정한다. 정면이나 위에서 보면 컨베이어와
 * 가드레일이 똑같은 가로 막대가 되어, 카드만 보고 구별할 수 없다.
 *
 * **결정론이 요건이다.** 같은 에셋을 다시 구웠을 때 그림이 미묘하게 달라지면
 * 재생성 전후를 비교할 수 없고, 목록이 이유 없이 들썩이는 것처럼 보인다.
 *
 * 절대 좌표가 아니라 중심 기준 오프셋을 돌려준다. 파라메트릭 빌더는 원점이
 * 발밑이라는 규약을 지키지만 외부 GLB 는 그 규약을 모른다 — 중심을 호출자가
 * 정하게 두면 두 경우가 같은 코드로 담긴다.
 */
export function thumbnailCamera(bbox: TwinAssetBBox): ThumbnailCamera {
  const width = positive(bbox.w);
  const height = positive(bbox.h);
  const depth = positive(bbox.d);

  const style = THUMBNAIL_STYLE.camera;
  const radius = Math.max(
    style.minRadius,
    Math.sqrt(width * width + height * height + depth * depth) / 2
  );

  const azimuth = style.azimuth * DEG2RAD;
  const elevation = style.elevation * DEG2RAD;
  // 화면 세로에 반지름이 꽉 차는 거리. 종횡비가 1 이라 가로도 같은 값으로 맞는다.
  const distance = (radius / Math.sin((style.fov * DEG2RAD) / 2)) * (1 + style.margin);

  return {
    offset: [
      Math.cos(elevation) * Math.sin(azimuth) * distance,
      Math.sin(elevation) * distance,
      Math.cos(elevation) * Math.cos(azimuth) * distance,
    ],
    distance,
    fov: style.fov,
  };
}

function positive(value: number | undefined): number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
}

// --- WebGL 계층 --------------------------------------------------------------

/** GPU 가 그리기를 끝냈는지 다시 물어보는 간격(ms). */
const GPU_POLL_MS = 4;

/**
 * GPU 가 방금 보낸 그리기를 끝낼 때까지 주 스레드를 놓고 기다린다.
 *
 * 그린 직후에 캔버스를 읽으면(`toBlob`) 브라우저는 GPU 가 다 그릴 때까지 주 스레드를
 * 세운다. GPU 가 있으면 몇 ms 지만 소프트웨어 WebGL 에서는 한 장에 90ms 다 — 여러 장을
 * 이어 구우면 그동안 화면이 멈춘다. 울타리(sync 객체)를 세워 두고 끝났는지만 틈틈이
 * 물으면 기다리는 동안 주 스레드가 논다. sync 의 상태는 한 태스크 안에서 바뀌지 않으므로
 * 태스크를 넘겨 가며 묻는다.
 */
function gpuFinished(
  gl: WebGLRenderingContext | WebGL2RenderingContext
): Promise<void> {
  if (!('fenceSync' in gl)) {
    return Promise.resolve();
  }
  const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
  if (!sync) {
    return Promise.resolve();
  }
  gl.flush();
  return new Promise(resolve => {
    const poll = () => {
      // 컨텍스트를 잃으면 끝났다는 답이 오지 않는다. 기다리지 않고 넘긴다(읽기가 빈 그림을 낸다).
      if (!gl.isContextLost() && gl.clientWaitSync(sync, 0, 0) === gl.TIMEOUT_EXPIRED) {
        setTimeout(poll, GPU_POLL_MS);
        return;
      }
      gl.deleteSync(sync);
      resolve();
    };
    poll();
  });
}

export interface ThumbnailSession {
  /** 에셋 하나를 굽는다. 그릴 것이 없으면 null. 컨텍스트를 잃었으면 던진다. */
  render(asset: TwinAsset): Promise<Blob | null>;
  dispose(): void;
}

/**
 * 렌더 세션을 연다.
 *
 * **렌더러 하나를 재사용한다.** 에셋마다 WebGLRenderer 를 만들면 브라우저의
 * 컨텍스트 상한(대개 16개)에 걸려, 열일곱 번째부터 조용히 검은 그림이 나온다.
 * 다 쓰면 반드시 `dispose()` 를 부른다. GLB 가 있는 에셋은 `assetModelUrl(slug)` 의 주소에서 받는다(없거나
 * `null` 이면 그리지 않는다).
 */
export async function createThumbnailSession(
  assetModelUrl?: (slug: string) => string | null
): Promise<ThumbnailSession> {
  const THREE = await import('three');
  const {RoomEnvironment} =
    await import('three/addons/environments/RoomEnvironment.js');

  const canvas = document.createElement('canvas');
  canvas.width = THUMBNAIL_SIZE;
  canvas.height = THUMBNAIL_SIZE;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: THUMBNAIL_STYLE.renderer.antialias,
    // toBlob 은 렌더 직후가 아니라 비동기로 백버퍼를 읽는다. 이 옵션이 없으면
    // 합성 뒤 버퍼가 비워져 빈 이미지가 나온다.
    preserveDrawingBuffer: true,
  });
  // devicePixelRatio 를 따르지 않는다 — 기기마다 다르면 같은 에셋이 관리자마다
  // 다른 크기로 구워진다.
  renderer.setPixelRatio(THUMBNAIL_STYLE.renderer.pixelRatio);
  renderer.setSize(THUMBNAIL_SIZE, THUMBNAIL_SIZE, false);
  renderer.setClearAlpha(THUMBNAIL_STYLE.clearAlpha);
  // 뷰어와 같은 톤 커브·색 공간. 다르게 두면 카드에서 본 설비와 씬에 놓은 설비가
  // 다른 색으로 보인다.
  const toneMappings = {'aces-filmic': THREE.ACESFilmicToneMapping} as const;
  const colorSpaces = {srgb: THREE.SRGBColorSpace} as const;
  renderer.toneMapping = toneMappings[THUMBNAIL_STYLE.toneMapping];
  renderer.toneMappingExposure = THUMBNAIL_STYLE.exposure;
  renderer.outputColorSpace = colorSpaces[THUMBNAIL_STYLE.colorSpace];

  const scene = new THREE.Scene();
  // 뷰어(TwinCanvas)와 같은 조명이다. 다르게 두면 카드에서 본 설비와 씬에 놓은
  // 설비가 다른 물건처럼 보인다.
  const {hemisphere, sun: sunStyle, fill: fillStyle} = THUMBNAIL_STYLE;
  scene.add(
    new THREE.HemisphereLight(hemisphere.sky, hemisphere.ground, hemisphere.intensity)
  );
  const sun = new THREE.DirectionalLight(sunStyle.color, sunStyle.intensity);
  sun.position.set(...sunStyle.position);
  scene.add(sun);
  const fill = new THREE.DirectionalLight(fillStyle.color, fillStyle.intensity);
  fill.position.set(...fillStyle.position);
  scene.add(fill);

  // 환경맵. 이것이 없으면 metalness 가 높은 재질(스테인리스·강판)이 반사할 것이
  // 없어 생기 없는 회색으로 구워진다. 스튜디오 룸이 카드에는 알맞다 — 하늘을 쓰면
  // 에셋마다 다른 시간대의 빛을 받은 것처럼 보인다.
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environments = {room: RoomEnvironment} as const;
  const roomTarget = pmrem.fromScene(
    new environments[THUMBNAIL_STYLE.environment](),
    THUMBNAIL_STYLE.environmentBlur
  );
  scene.environment = roomTarget.texture;

  const {fov, near, far} = THUMBNAIL_STYLE.camera;
  const camera = new THREE.PerspectiveCamera(fov, 1, near, far);

  async function build(asset: TwinAsset): Promise<TThree.Object3D | null> {
    if (asset.is_parametric) {
      const builder = asset.builder_id
        ? getParametricBuilder(asset.builder_id)
        : undefined;
      if (!builder) {
        return null;
      }
      // 기본 파라미터로 굽는다. 카탈로그 카드는 "이 설비가 무엇인가"를 보여 주는
      // 자리고, 치수는 놓은 뒤 속성 패널에서 정한다.
      const mesh = buildParametric(builder.id, defaultParams(builder));
      if (!mesh) {
        return null;
      }
      const geometry = toBufferGeometry(THREE, mesh);
      const materials = materialOrder(mesh).map(key => parametricMaterial(THREE, key));
      return new THREE.Mesh(geometry, materials);
    }

    const url = assetModelUrl?.(asset.slug) ?? null;
    if (!url) {
      return null;
    }
    const loaded = await loadTwinAsset(url);
    // 로더 캐시가 원본을 들고 있다. 그대로 씬에 넣으면 dispose 할 때 캐시가 손상된다.
    return loaded ? loaded.scene.clone(true) : null;
  }

  /** 파라메트릭 메시만 정리한다 — GLB 는 clone 이라 지오메트리를 캐시와 공유한다. */
  function release(object: TThree.Object3D): void {
    const mesh = object as TThree.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    mesh.geometry.dispose();
    const material = mesh.material;
    if (Array.isArray(material)) {
      material.forEach(entry => entry.dispose());
    } else {
      material.dispose();
    }
  }

  return {
    async render(asset) {
      const object = await build(asset);
      if (!object) {
        return null;
      }

      scene.add(object);
      try {
        // DB 의 bbox 가 아니라 실제 지오메트리에서 잰다. 둘은 같아야 하지만,
        // 어긋났을 때 잘린 그림을 내보내는 대신 눈에 보이는 것을 담는다.
        const box = new THREE.Box3().setFromObject(object);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const view = thumbnailCamera({w: size.x, h: size.y, d: size.z});

        camera.fov = view.fov;
        camera.position.set(
          center.x + view.offset[0],
          center.y + view.offset[1],
          center.z + view.offset[2]
        );
        camera.updateProjectionMatrix();
        camera.lookAt(center);

        renderer.render(scene, camera);
        const gl = renderer.getContext();
        // 컨텍스트를 잃었으면(GPU 가 다시 시작했다 · 탭이 뒤로 갔다) 버퍼가 비어 있다.
        // 빈 그림을 썸네일로 내보내지 않는다.
        if (gl.isContextLost()) {
          throw new Error('thumbnail: WebGL context lost');
        }
        await gpuFinished(gl);
        return await new Promise<Blob | null>(resolve => {
          canvas.toBlob(resolve, THUMBNAIL_MIME, THUMBNAIL_QUALITY);
        });
      } finally {
        scene.remove(object);
        release(object);
      }
    },
    dispose() {
      scene.environment = null;
      roomTarget.dispose();
      pmrem.dispose();
      // dispose() 만으로는 GL 컨텍스트가 바로 반납되지 않는다. 관리자가 페이지를
      // 오가며 세션을 여닫으면 컨텍스트 상한에 걸리므로 명시적으로 놓는다.
      renderer.dispose();
      renderer.forceContextLoss();
    },
  };
}
