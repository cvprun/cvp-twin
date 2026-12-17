/**
 * 씬 그래프의 오브젝트 조립 — 노드 하나를 three 의 그룹으로 짓고(기본 도형 · 파라메트릭 · GLB), 흐름 표시자 · 화면 평면 ·
 * 카메라 프러스텀을 얹고, 상태색 · 노드 색을 입힌다. `TwinCanvas` 가 씬을 맞출 때 부른다.
 *
 * React 에 닿지 않고 three 를 인자로 받으므로 실제 three 로 시험한다(`scene-objects.test.ts`).
 */
import {buildGeometry} from '@/lib/modeler/primitives';
import {loadTwinAsset, type LoadedAsset} from '@/lib/twin/asset-loader';
import {cloneScene} from '@/lib/twin/clone-scene';
import type {TwinNode, TwinNodeSource} from '@/lib/twin/document';
import {loadTwinModel} from '@/lib/twin/model-loader';
import {buildParametric} from '@/lib/twin/parametric';
import {
  cameraAspectFromParams,
  cameraAspectRatio,
} from '@/lib/twin/parametric/builders/scene-camera';
import {
  materialOrder,
  parametricMaterial,
  toBufferGeometry,
} from '@/lib/twin/parametric/geometry';
import type {ScreenRect} from '@/lib/twin/parametric/types';
import type {TwinNodeAnimation} from '@/lib/twin/readings';
import {frustumLines, isSceneCameraNode} from '@/lib/twin/view-camera';

import type * as TThree from 'three';

/** 흐름 표시자의 수. */
export const FLOW_MARKERS = 8;

/** 프러스텀 선 색. 선택 하이라이트(하늘색)·상태색과 겹치지 않는 앰버. */
const FRUSTUM_COLOR = 0xfbbf24;

/** GLB 노드의 주소를 정하는 host 의 함수(`TwinCanvasProps` 의 둘). */
export interface GlbUrls {
  assetModelUrl?: (slug: string) => string | null;
  modelContentUrl?: (model: {modelId: string; key: string}) => string | null;
}

/** GLB 노드의 주소. 정할 수 없으면 null. */
export function glbUrl(
  source: Extract<TwinNodeSource, {kind: 'asset' | 'model'}>,
  urls: GlbUrls
): string | null {
  return source.kind === 'asset'
    ? (urls.assetModelUrl?.(source.slug) ?? null)
    : (urls.modelContentUrl?.({modelId: source.modelId, key: source.key}) ?? null);
}

/**
 * 노드의 지오메트리를 결정하는 값들. 이 문자열이 같으면 다시 만들지 않는다 —
 * 배치 중에는 변형만 바뀌는데, 매번 지오메트리를 다시 만들면 드래그가 끊긴다.
 */
export function geometrySignature(
  node: TwinNode,
  animation: TwinNodeAnimation | undefined,
  urls: GlbUrls
): string {
  const {source} = node;
  switch (source.kind) {
    case 'primitive':
      return `p|${source.primitive}|${JSON.stringify(source.params)}`;
    case 'asset':
      // 주소가 서명에 들어간다. 없던 주소가 생기면 자리 표시를 GLB 로 바꾼다.
      return `a|${source.slug}|${glbUrl(source, urls) ?? ''}`;
    case 'model':
      return `m|${source.key}|${glbUrl(source, urls) ?? ''}`;
    case 'parametric':
      // 관절각 덮어쓰기가 서명에 들어간다. 값이 같으면 지오메트리를 다시 만들지
      // 않으므로, 양자화(animation.ts)가 곧 재생성 빈도의 상한이 된다.
      return `b|${source.builderId}|${JSON.stringify({
        ...source.params,
        ...animation?.params,
      })}`;
  }
}

/** 카메라 노드의 수직 화각(도). 빌더 기본값과 같은 50 으로 되돌아간다. */
export function cameraFov(node: TwinNode): number {
  const fov = node.source.kind === 'parametric' ? node.source.params.fov : undefined;
  return typeof fov === 'number' && Number.isFinite(fov) ? fov : 50;
}

/**
 * 카메라 노드에 프러스텀 선을 얹거나 뗀다.
 *
 * 선은 `MeshBuilder` 가 못 그린다(삼각형만). 레이캐스트에서 빼는 이유는 three 의
 * 선 판정 두께(`Line.threshold`)가 기본 1 m 라, 두면 프러스텀 근처를 누를 때마다
 * 카메라가 잡히기 때문이다. `noBounds` 는 맞춤 경계 계산이 건너뛴다.
 */
export function syncCameraHelper(
  THREE: typeof TThree,
  group: TThree.Group,
  node: TwinNode,
  show: boolean
): void {
  const existing = group.userData.cameraHelper as TThree.LineSegments | undefined;
  const wanted = show && isSceneCameraNode(node);
  if (!wanted) {
    if (existing) {
      group.remove(existing);
      existing.geometry.dispose();
      (existing.material as TThree.Material).dispose();
      group.userData.cameraHelper = undefined;
    }
    return;
  }
  if (existing) {
    return;
  }
  const params = node.source.kind === 'parametric' ? node.source.params : {};
  const range =
    typeof params.range === 'number' && Number.isFinite(params.range)
      ? params.range
      : 6;
  const lines = frustumLines(
    cameraFov(node),
    cameraAspectRatio(cameraAspectFromParams(params)),
    range
  );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(lines, 3));
  const helper = new THREE.LineSegments(
    geometry,
    new THREE.LineBasicMaterial({color: FRUSTUM_COLOR})
  );
  helper.raycast = () => {};
  helper.userData.noBounds = true;
  group.add(helper);
  group.userData.cameraHelper = helper;
}

export function disposeChildren(root: TThree.Object3D): void {
  root.traverse(child => {
    const mesh = child as TThree.Mesh;
    if (mesh === (root as TThree.Mesh)) {
      return;
    }
    mesh.geometry?.dispose?.();
    const material = mesh.material as TThree.Material | TThree.Material[] | undefined;
    if (Array.isArray(material)) {
      material.forEach(item => item.dispose());
    } else {
      material?.dispose?.();
    }
  });
}

/**
 * GLB 한 장을 받아 온다. 전역 카탈로그와 프로젝트 모델이 갈리는 유일한 자리다 —
 * 그 아래(자리 표시 교체·재질 clone)는 완전히 같아서 한 경로로 흐른다.
 */
export function loadGlb(
  source: Extract<TwinNodeSource, {kind: 'asset' | 'model'}>,
  urls: GlbUrls
): Promise<LoadedAsset | null> {
  const url = glbUrl(source, urls);
  // 주소를 모르면 받을 수 없다 — 자리 표시가 남는다.
  if (!url) {
    return Promise.resolve(null);
  }
  return source.kind === 'asset' ? loadTwinAsset(url) : loadTwinModel(url);
}

export async function populate(
  THREE: typeof TThree,
  group: TThree.Group,
  node: TwinNode,
  animation: TwinNodeAnimation | undefined,
  urls: GlbUrls,
  cancelled: () => boolean
): Promise<void> {
  const {source} = node;

  if (source.kind === 'primitive') {
    const geometry = buildGeometry(THREE, source.primitive, source.params);
    const material = new THREE.MeshStandardMaterial({
      color: node.color,
      metalness: 0.1,
      roughness: 0.7,
    });
    group.add(new THREE.Mesh(geometry, material));
    return;
  }

  if (source.kind === 'parametric') {
    const mesh = buildParametric(source.builderId, {
      ...source.params,
      ...animation?.params,
    });
    if (!mesh) {
      // 모르는 빌더 — 자리 표시 상자를 둔다. 아무것도 안 그리면 사용자는
      // 노드를 지운 줄 알고, 트리에 남은 항목과 어긋난다.
      group.add(placeholder(THREE));
      return;
    }
    const geometry = toBufferGeometry(THREE, mesh);
    const order = materialOrder(mesh);
    const materials = order.map(key => parametricMaterial(THREE, key));
    const built = new THREE.Mesh(geometry, materials);
    built.castShadow = true;
    built.receiveShadow = true;
    group.add(built);
    // 화면 사각형은 정점이 아니라 별도 기록이다 — 영상 평면이 얹힐 자리.
    group.userData.screenRects = mesh.screens ?? [];
    group.userData.gizmo = mesh.environment?.gizmo === true;
    return;
  }

  // GLB — 전역 카탈로그 에셋이든 프로젝트가 올린 모델이든 여기서 만난다. 둘 다
  // 도착 전까지 자리 표시로 버틴다.
  const holder = placeholder(THREE);
  group.add(holder);

  // 서명을 await 전에 잡아 둔다. 돌아왔을 때 그룹의 서명이 달라졌다면 그 사이
  // 노드가 다른 것으로 바뀐 것이라, 지금 받아 온 것을 붙이면 안 된다.
  const signature = group.userData.signature as string | undefined;
  const loaded = await loadGlb(source, urls);
  if (cancelled() || group.userData.signature !== signature) {
    return;
  }
  if (!loaded) {
    return; // 자리 표시를 남긴다 — 무엇이 안 왔는지는 보여야 한다.
  }
  const instance = await cloneScene(loaded.scene);
  if (cancelled() || group.userData.signature !== signature) {
    return;
  }
  group.remove(holder);
  holder.geometry.dispose();
  (holder.material as TThree.Material).dispose();

  // 재질은 공유하면 한 노드의 하이라이트가 같은 에셋 전부를 물들인다.
  instance.traverse(child => {
    const mesh = child as TThree.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const material = mesh.material as TThree.Material | TThree.Material[];
    mesh.material = Array.isArray(material)
      ? material.map(item => item.clone())
      : material.clone();
  });
  group.add(instance);
}

/**
 * 흐름 표시자를 붙이거나 뗀다.
 *
 * 벨트 표면 UV 를 굴리는 대신 표시자를 흘려보내는 이유는 둘이다 — 파라메트릭
 * 메시에는 UV 가 없고, "몇 m/s 로 도는가"는 표시자 간격으로 읽는 편이 정확하다.
 */
export function setFlow(
  THREE: typeof TThree,
  group: TThree.Group,
  speed: number
): void {
  const existing = group.userData.flowMarkers as TThree.Object3D | undefined;

  if (speed === 0) {
    if (existing) {
      group.remove(existing);
      disposeChildren(existing);
      group.userData.flowMarkers = undefined;
    }
    return;
  }

  if (existing) {
    return;
  }

  const markers = new THREE.Group();
  // 레이캐스트에서 빼야 표시자를 클릭했을 때 노드가 아니라 표시자가 잡히는
  // 일이 없다. 노드 id 를 심지 않는 것으로 충분하다(선택은 조상까지 거슬러 오른다).
  const geometry = new THREE.BoxGeometry(0.16, 0.16, 0.16);
  const material = new THREE.MeshStandardMaterial({
    color: '#38bdf8',
    emissive: '#0ea5e9',
    emissiveIntensity: 0.6,
    roughness: 0.4,
  });
  for (let i = 0; i < FLOW_MARKERS; i++) {
    const marker = new THREE.Mesh(geometry, material);
    // 벨트 위 약간. 정확한 높이는 설비마다 다르지만, 표시자가 하는 말은
    // "이 설비가 이 방향으로 이만큼 빠르게 흐른다"라서 높이는 부차적이다.
    marker.position.set(0, 1.0, 0);
    markers.add(marker);
  }
  group.add(markers);
  group.userData.flowMarkers = markers;
  group.userData.flowPhase = 0;
}

/**
 * 화면 사각형마다 이미지 평면을 얹거나(텍스처 있음) 전부 뗀다(없음).
 *
 * 평면을 화면 상자에 직접 입히지 않는 이유는 파라메트릭 메시에 UV 가 없기
 * 때문이고, 텍스처가 없을 때 평면을 두지 않는 이유는 검은 유리(screen 재질)가
 * 이미 꺼진 화면을 그리고 있기 때문이다. `toneMapped: false` — 발광체처럼 보여야
 * 어두운 씬에서 이미지가 회색으로 가라앉지 않는다.
 */
export function syncScreenPlanes(
  THREE: typeof TThree,
  group: TThree.Group,
  texture: TThree.Texture | null
): void {
  const existing = (group.userData.screenPlanes as TThree.Mesh[] | undefined) ?? [];
  for (const plane of existing) {
    group.remove(plane);
    plane.geometry.dispose();
    (plane.material as TThree.Material).dispose();
  }
  group.userData.screenPlanes = undefined;

  const rects = group.userData.screenRects as readonly ScreenRect[] | undefined;
  if (!texture || !rects || rects.length === 0) {
    return;
  }

  const basis = new THREE.Matrix4();
  const right = new THREE.Vector3();
  const up = new THREE.Vector3();
  const normal = new THREE.Vector3();
  const planes: TThree.Mesh[] = [];
  for (const rect of rects) {
    right.set(rect.right[0], rect.right[1], rect.right[2]);
    up.set(rect.up[0], rect.up[1], rect.up[2]);
    normal.crossVectors(right, up);
    basis.makeBasis(right, up, normal);

    const plane = new THREE.Mesh(
      new THREE.PlaneGeometry(rect.width, rect.height),
      new THREE.MeshBasicMaterial({map: texture, toneMapped: false})
    );
    plane.position.set(rect.center[0], rect.center[1], rect.center[2]);
    plane.quaternion.setFromRotationMatrix(basis);
    group.add(plane);
    planes.push(plane);
  }
  group.userData.screenPlanes = planes;
}

export function placeholder(THREE: typeof TThree): TThree.Mesh {
  return new THREE.Mesh(
    new THREE.BoxGeometry(1, 1, 1),
    new THREE.MeshStandardMaterial({
      color: '#334155',
      transparent: true,
      opacity: 0.45,
      roughness: 0.9,
    })
  );
}

export function forEachMaterial(
  root: TThree.Object3D,
  visit: (material: TThree.MeshStandardMaterial) => void
): void {
  root.traverse(child => {
    const mesh = child as TThree.Mesh;
    if (!mesh.isMesh) {
      return;
    }
    const material = mesh.material as
      TThree.MeshStandardMaterial | TThree.MeshStandardMaterial[];
    if (Array.isArray(material)) {
      material.forEach(visit);
    } else if (material) {
      visit(material);
    }
  });
}

export function setEmissive(root: TThree.Object3D, hex: number): void {
  forEachMaterial(root, material => {
    // 켜진 등기구는 상태색이 아니다. 알람이 걸릴 때마다 실내 조명이 꺼졌다 켜지면
    // 무엇이 알람인지 읽히지 않는다.
    if (material.userData.lamp) {
      return;
    }
    material.emissive?.setHex(hex);
    material.emissiveIntensity = hex === 0 ? 0 : 0.35;
  });
}

/**
 * 프리미티브만 노드 색을 그대로 쓴다. 에셋·파라메트릭은 자체 재질이 있어서,
 * 노드 색으로 통째로 덮으면 벨트와 프레임의 구분이 사라진다.
 */
export function applyTint(group: TThree.Group, color: string): void {
  const signature = group.userData.signature as string | undefined;
  if (!signature?.startsWith('p|')) {
    return;
  }
  forEachMaterial(group, material => {
    if (`#${material.color.getHexString()}` !== color.toLowerCase()) {
      material.color.set(color);
    }
  });
}
