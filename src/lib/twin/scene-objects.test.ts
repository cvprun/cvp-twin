import * as THREE from 'three';
import {beforeEach, describe, expect, it, vi} from 'vitest';

import {createTwinNode, type TwinNode} from '@/lib/twin/document';
import {getParametricBuilder} from '@/lib/twin/parametric';
import {defaultParams} from '@/lib/twin/parametric/default-params';
import {materialOrder} from '@/lib/twin/parametric/geometry';
import {buildParametric} from '@/lib/twin/parametric';
import type {ScreenRect} from '@/lib/twin/parametric/types';
import {
  FLOW_MARKERS,
  applyTint,
  cameraFov,
  disposeChildren,
  geometrySignature,
  glbUrl,
  populate,
  setEmissive,
  setFlow,
  syncCameraHelper,
  syncScreenPlanes,
  type GlbUrls,
} from '@/lib/twin/scene-objects';
import {SCENE_CAMERA_ID} from '@/lib/twin/parametric/builders/scene-camera';

// GLB 는 받지 않는다. 로더 둘을 대역으로 두고, 시험마다 무엇을 줄지(또는 언제 줄지) 정한다.
const loaders = vi.hoisted(() => ({
  asset: vi.fn<(url: string) => Promise<{scene: unknown} | null>>(),
  model: vi.fn<(url: string) => Promise<{scene: unknown} | null>>(),
}));
vi.mock('@/lib/twin/asset-loader', () => ({loadTwinAsset: loaders.asset}));
vi.mock('@/lib/twin/model-loader', () => ({loadTwinModel: loaders.model}));

const URLS: GlbUrls = {
  assetModelUrl: slug => `https://assets.test/${slug}.glb`,
  modelContentUrl: ({modelId, key}) => `https://models.test/${modelId}/${key}`,
};

const box = () => createTwinNode({kind: 'primitive', primitive: 'box', params: {}});
const parametric = (builderId: string, params: Record<string, unknown> = {}) =>
  createTwinNode({kind: 'parametric', builderId, params: params as never});
const asset = (slug = 'press') => createTwinNode({kind: 'asset', slug});
const model = () => createTwinNode({kind: 'model', modelId: 'm-1', key: 'hall.glb'});

/** 받은 GLB 의 장면 대역. 재질 하나를 가진 메시 하나다. */
function glbScene() {
  const scene = new THREE.Group();
  scene.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(1, 1, 1),
      new THREE.MeshStandardMaterial({color: '#ff0000'})
    )
  );
  return scene;
}

function meshesOf(root: THREE.Object3D): THREE.Mesh[] {
  const found: THREE.Mesh[] = [];
  root.traverse(child => {
    if ((child as THREE.Mesh).isMesh) {
      found.push(child as THREE.Mesh);
    }
  });
  return found;
}

/** 자리 표시(반투명 회색 상자)인가. */
function isPlaceholder(mesh: THREE.Mesh): boolean {
  const material = mesh.material as THREE.MeshStandardMaterial;
  return (
    mesh.geometry.type === 'BoxGeometry' &&
    material.transparent &&
    material.opacity === 0.45
  );
}

async function built(node: TwinNode, urls: GlbUrls = URLS, cancelled = () => false) {
  const group = new THREE.Group();
  group.userData.signature = geometrySignature(node, undefined, urls);
  await populate(THREE, group, node, undefined, urls, cancelled);
  return group;
}

beforeEach(() => {
  loaders.asset.mockReset();
  loaders.model.mockReset();
});

describe('geometrySignature', () => {
  it('같은 노드 · 애니메이션 · 주소면 같다', () => {
    const node = parametric('conveyor-belt', {length: 6});
    expect(geometrySignature(node, {params: {}} as never, URLS)).toBe(
      geometrySignature({...node}, {params: {}} as never, URLS)
    );
  });

  it('기본 도형 · 빌더의 매개변수가 바뀌면 다르다', () => {
    const belt = parametric('conveyor-belt', {length: 6});
    expect(geometrySignature(belt, undefined, URLS)).not.toBe(
      geometrySignature(parametric('conveyor-belt', {length: 7}), undefined, URLS)
    );
    const cube = box();
    const wide = {
      ...cube,
      source: {...cube.source, params: {width: 3}},
    } as TwinNode;
    expect(geometrySignature(cube, undefined, URLS)).not.toBe(
      geometrySignature(wide, undefined, URLS)
    );
  });

  it('애니메이션의 매개변수가 바뀌면 다르다', () => {
    const arm = parametric('cobot-kinematic');
    expect(geometrySignature(arm, {params: {j1: 10}} as never, URLS)).not.toBe(
      geometrySignature(arm, {params: {j1: 20}} as never, URLS)
    );
  });

  // 주소가 없던 GLB 노드는 자리 표시다. 주소가 생기면 다시 지어 GLB 로 바꾼다.
  it('GLB 의 주소가 바뀌면 다르다', () => {
    const press = asset();
    const none: GlbUrls = {};
    expect(geometrySignature(press, undefined, none)).not.toBe(
      geometrySignature(press, undefined, URLS)
    );
    const hall = model();
    expect(geometrySignature(hall, undefined, URLS)).not.toBe(
      geometrySignature(hall, undefined, {
        modelContentUrl: () => 'https://models.test/other',
      })
    );
  });

  it('위치 · 이름 · 색만 바뀌면 같다(끌기 중에 다시 짓지 않는다)', () => {
    const belt = parametric('conveyor-belt');
    const moved: TwinNode = {
      ...belt,
      position: [3, 0, 1],
      name: 'Moved',
      color: '#123456',
    };
    expect(geometrySignature(moved, undefined, URLS)).toBe(
      geometrySignature(belt, undefined, URLS)
    );
  });
});

describe('glbUrl', () => {
  it('에셋은 slug 로, 올린 모델은 id · 키로 주소를 묻는다', () => {
    expect(glbUrl({kind: 'asset', slug: 'press'}, URLS)).toBe(
      'https://assets.test/press.glb'
    );
    expect(glbUrl({kind: 'model', modelId: 'm-1', key: 'hall.glb'}, URLS)).toBe(
      'https://models.test/m-1/hall.glb'
    );
    expect(glbUrl({kind: 'asset', slug: 'press'}, {})).toBeNull();
  });
});

describe('populate', () => {
  it('기본 도형은 노드 색의 메시 하나다', async () => {
    const node = {...box(), color: '#22c55e'};
    const group = await built(node);

    const [mesh] = meshesOf(group);
    expect(meshesOf(group)).toHaveLength(1);
    expect(
      `#${(mesh.material as THREE.MeshStandardMaterial).color.getHexString()}`
    ).toBe('#22c55e');
  });

  it('아는 빌더는 materialOrder 의 차례로 재질을 가진 메시 하나와 화면 자리를 둔다', async () => {
    const builder = getParametricBuilder('display-panel')!;
    const node = parametric('display-panel', defaultParams(builder));
    const group = await built(node);
    const expected = buildParametric('display-panel', defaultParams(builder))!;

    const [mesh] = meshesOf(group);
    const materials = mesh.material as THREE.MeshStandardMaterial[];
    expect(meshesOf(group)).toHaveLength(1);
    expect(materials).toHaveLength(materialOrder(expected).length);
    expect(mesh.castShadow).toBe(true);
    expect(group.userData.screenRects).toEqual(expected.screens);
  });

  it.each(['nope', 'toString'])('모르는 빌더(%s)는 자리 표시다', async builderId => {
    const group = await built(parametric(builderId));

    const meshes = meshesOf(group);
    expect(meshes).toHaveLength(1);
    expect(isPlaceholder(meshes[0])).toBe(true);
  });

  it('주소가 없는 GLB 노드는 받지 않고 자리 표시를 둔다', async () => {
    const group = await built(asset(), {});

    expect(loaders.asset).not.toHaveBeenCalled();
    expect(meshesOf(group).every(isPlaceholder)).toBe(true);
  });

  it('받지 못하면 자리 표시를 남긴다', async () => {
    loaders.asset.mockResolvedValue(null);
    const group = await built(asset());

    expect(loaders.asset).toHaveBeenCalledWith('https://assets.test/press.glb');
    expect(meshesOf(group).every(isPlaceholder)).toBe(true);
  });

  // 재질을 원본과 나누면 한 노드의 하이라이트가 같은 에셋 전부를 물들인다.
  it('받으면 자리 표시를 걷고 재질까지 복제한 사본을 단다', async () => {
    const scene = glbScene();
    loaders.asset.mockResolvedValue({scene});
    const group = await built(asset());

    const [mesh] = meshesOf(group);
    const [original] = meshesOf(scene);
    expect(meshesOf(group)).toHaveLength(1);
    expect(isPlaceholder(mesh)).toBe(false);
    expect(mesh).not.toBe(original);
    expect(mesh.material).not.toBe(original.material);
  });

  it('올린 모델은 모델 로더로 받는다', async () => {
    loaders.model.mockResolvedValue({scene: glbScene()});
    await built(model());

    expect(loaders.model).toHaveBeenCalledWith('https://models.test/m-1/hall.glb');
    expect(loaders.asset).not.toHaveBeenCalled();
  });

  it('받는 사이에 취소되면 받은 것을 달지 않는다', async () => {
    let cancelled = false;
    loaders.asset.mockImplementation(async () => {
      cancelled = true;
      return {scene: glbScene()};
    });
    const group = await built(asset(), URLS, () => cancelled);

    expect(meshesOf(group).every(isPlaceholder)).toBe(true);
  });

  it('받는 사이에 노드가 바뀌었으면(서명이 다르면) 받은 것을 달지 않는다', async () => {
    const group = new THREE.Group();
    const node = asset();
    group.userData.signature = geometrySignature(node, undefined, URLS);
    loaders.asset.mockImplementation(async () => {
      group.userData.signature = 'changed';
      return {scene: glbScene()};
    });

    await populate(THREE, group, node, undefined, URLS, () => false);

    expect(meshesOf(group).every(isPlaceholder)).toBe(true);
  });
});

describe('setEmissive · applyTint', () => {
  it('상태색을 입히되 스스로 빛나는 재질(userData.lamp)은 건너뛴다', () => {
    const root = new THREE.Group();
    const plain = new THREE.MeshStandardMaterial();
    const lamp = new THREE.MeshStandardMaterial({emissive: '#ffffff'});
    lamp.userData.lamp = true;
    lamp.emissiveIntensity = 1.4;
    root.add(new THREE.Mesh(new THREE.BoxGeometry(), [plain, lamp]));

    setEmissive(root, 0xff0000);
    expect(plain.emissive.getHex()).toBe(0xff0000);
    expect(plain.emissiveIntensity).toBe(0.35);
    expect(lamp.emissive.getHex()).toBe(0xffffff);
    expect(lamp.emissiveIntensity).toBe(1.4);

    setEmissive(root, 0);
    expect(plain.emissiveIntensity).toBe(0);
  });

  it('노드 색은 기본 도형에만 입힌다', async () => {
    const primitive = await built(box());
    const belt = await built(parametric('conveyor-belt'));
    const beltColors = meshesOf(belt).flatMap(mesh =>
      (mesh.material as THREE.MeshStandardMaterial[]).map(material =>
        material.color.getHex()
      )
    );

    applyTint(primitive, '#ABCDEF');
    applyTint(belt, '#abcdef');

    const [mesh] = meshesOf(primitive);
    expect((mesh.material as THREE.MeshStandardMaterial).color.getHexString()).toBe(
      'abcdef'
    );
    expect(
      meshesOf(belt).flatMap(item =>
        (item.material as THREE.MeshStandardMaterial[]).map(material =>
          material.color.getHex()
        )
      )
    ).toEqual(beltColors);
  });
});

describe('setFlow', () => {
  it('속도가 있으면 표시자를 한 번 달고, 0 이면 떼어 치운다', () => {
    const group = new THREE.Group();

    setFlow(THREE, group, 1.2);
    const markers = group.userData.flowMarkers as THREE.Group;
    expect(markers.children).toHaveLength(FLOW_MARKERS);
    setFlow(THREE, group, 2);
    expect(group.userData.flowMarkers).toBe(markers);

    const dispose = vi.spyOn((markers.children[0] as THREE.Mesh).geometry, 'dispose');
    setFlow(THREE, group, 0);
    expect(group.userData.flowMarkers).toBeUndefined();
    expect(group.children).not.toContain(markers);
    expect(dispose).toHaveBeenCalled();
  });
});

describe('syncScreenPlanes', () => {
  const rect = (x: number): ScreenRect => ({
    center: [x, 1, 0.01],
    right: [1, 0, 0],
    up: [0, 1, 0],
    width: 1.6,
    height: 0.9,
  });

  it('화면 자리마다 평면을 하나 얹고, 다시 맞추면 앞의 것을 치운다', () => {
    const group = new THREE.Group();
    group.userData.screenRects = [rect(0), rect(2)];
    const texture = new THREE.Texture();

    syncScreenPlanes(THREE, group, texture);
    const first = group.userData.screenPlanes as THREE.Mesh[];
    expect(first).toHaveLength(2);
    expect(first[1].position.x).toBe(2);
    expect((first[0].material as THREE.MeshBasicMaterial).map).toBe(texture);

    group.userData.screenRects = [rect(0)];
    syncScreenPlanes(THREE, group, texture);
    expect(group.userData.screenPlanes).toHaveLength(1);
    for (const plane of first) {
      expect(group.children).not.toContain(plane);
    }
  });

  it('텍스처가 없으면 평면을 모두 뗀다', () => {
    const group = new THREE.Group();
    group.userData.screenRects = [rect(0)];
    syncScreenPlanes(THREE, group, new THREE.Texture());

    syncScreenPlanes(THREE, group, null);

    expect(group.userData.screenPlanes).toBeUndefined();
    expect(group.children).toHaveLength(0);
  });
});

describe('카메라 노드', () => {
  const camera = (params: Record<string, unknown> = {}) =>
    parametric(SCENE_CAMERA_ID, params);

  it('화각은 노드의 fov 이고, 없거나 쓸 수 없으면 50 이다', () => {
    expect(cameraFov(camera({fov: 35}))).toBe(35);
    expect(cameraFov(camera({fov: Number.NaN}))).toBe(50);
    expect(cameraFov(box())).toBe(50);
  });

  it('보이라면 프러스텀 선을 한 번 얹고(고르기에서 빠진다), 아니면 뗀다', () => {
    const group = new THREE.Group();
    const node = camera();

    syncCameraHelper(THREE, group, node, true);
    const helper = group.userData.cameraHelper as THREE.LineSegments;
    expect(group.children).toContain(helper);
    expect(helper.userData.noBounds).toBe(true);
    const hits: THREE.Intersection[] = [];
    helper.raycast(new THREE.Raycaster(), hits);
    expect(hits).toEqual([]);
    syncCameraHelper(THREE, group, node, true);
    expect(group.userData.cameraHelper).toBe(helper);

    syncCameraHelper(THREE, group, node, false);
    expect(group.children).not.toContain(helper);
    expect(group.userData.cameraHelper).toBeUndefined();
  });

  it('카메라가 아닌 노드에는 얹지 않는다', () => {
    const group = new THREE.Group();
    syncCameraHelper(THREE, group, box(), true);
    expect(group.children).toHaveLength(0);
  });
});

describe('disposeChildren', () => {
  it('자식의 지오메트리 · 재질(배열 포함)을 치우고 뿌리는 건드리지 않는다', () => {
    const root = new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial());
    const child = new THREE.Mesh(new THREE.BoxGeometry(), [
      new THREE.MeshBasicMaterial(),
      new THREE.MeshBasicMaterial(),
    ]);
    root.add(child);
    const spies = [
      vi.spyOn(child.geometry, 'dispose'),
      ...(child.material as THREE.Material[]).map(material =>
        vi.spyOn(material, 'dispose')
      ),
    ];
    const rootDispose = vi.spyOn(root.geometry, 'dispose');

    disposeChildren(root);

    for (const spy of spies) {
      expect(spy).toHaveBeenCalled();
    }
    expect(rootDispose).not.toHaveBeenCalled();
  });
});
