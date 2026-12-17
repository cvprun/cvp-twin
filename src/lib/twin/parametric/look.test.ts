import {describe, expect, it, vi} from 'vitest';

import {buildParametric, getParametricBuilder} from '@/lib/twin/parametric';
import {defaultParams} from '@/lib/twin/parametric/default-params';
import {
  LOOK_LENGTH,
  lookOf,
  lookOfMesh,
  materialLook,
} from '@/lib/twin/parametric/look.testing';
import type {MeshData, ParametricBuilder} from '@/lib/twin/parametric/types';
import {THUMBNAIL_STYLE} from '@/lib/twin/thumbnail-style';

// 썸네일은 `parametricMaterial` 이 만든 three 재질로 그린다. 그 결과가 달라지면(투명 · 양면 · 깊이 쓰기 등) 그림이
// 달라지므로 표지도 달라져야 한다. 켜면 재질 하나를 양면으로 바꾸는 대역을 둔다(끄면 원래 함수와 같다).
const tweak = vi.hoisted(() => ({doubleSided: false}));
vi.mock('@/lib/twin/parametric/geometry', async importOriginal => {
  const actual =
    await importOriginal<typeof import('@/lib/twin/parametric/geometry')>();
  return {
    ...actual,
    parametricMaterial: (...args: Parameters<typeof actual.parametricMaterial>) => {
      const material = actual.parametricMaterial(...args);
      if (tweak.doubleSided) {
        material.side = args[0].DoubleSide;
      }
      return material;
    },
  };
});

function builderOf(id: string): ParametricBuilder {
  const builder = getParametricBuilder(id);
  if (!builder) {
    throw new Error(`레지스트리에 ${id} 가 없다`);
  }
  return builder;
}

const CONVEYOR = builderOf('conveyor-belt');

function meshOf(builder: ParametricBuilder): MeshData {
  return builder.build(defaultParams(builder));
}

/** 첫 정점의 x 를 `meters` 만큼 옮긴 메시. */
function nudged(mesh: MeshData, meters: number): MeshData {
  const positions = new Float32Array(mesh.positions);
  positions[0] += meters;
  return {...mesh, positions};
}

describe('lookOf', () => {
  it('16진 글자 16자다', () => {
    expect(lookOf(CONVEYOR)).toMatch(/^[0-9a-f]+$/);
    expect(lookOf(CONVEYOR)).toHaveLength(LOOK_LENGTH);
    expect(LOOK_LENGTH).toBe(16);
  });

  // 표지가 지을 때마다 달라지면 구운 그림이 늘 낡은 것으로 보인다.
  it('같은 빌더를 두 번 지어도 같다', () => {
    expect(lookOf(CONVEYOR)).toBe(lookOf(CONVEYOR));
    expect(lookOfMesh(meshOf(CONVEYOR))).toBe(lookOf(CONVEYOR));
  });

  it('빌더가 다르면 다르다', () => {
    expect(lookOf(builderOf('conveyor-roller'))).not.toBe(lookOf(CONVEYOR));
  });

  // 굽는 쪽(`asset-thumbnail.ts`)은 `buildParametric` 으로 메시를 짓는다(매개변수를 고르고 검사한다).
  it('굽는 쪽과 같은 함수로 지은 메시의 표지다', () => {
    for (const id of [
      'conveyor-belt',
      'display-panel',
      'sky-dome',
      'cobot-kinematic',
    ]) {
      const builder = builderOf(id);
      const mesh = buildParametric(builder.id, defaultParams(builder));
      expect(mesh, id).not.toBeNull();
      expect(lookOf(builder), id).toBe(lookOfMesh(mesh!));
    }
  });
});

describe('lookOfMesh — 그림이 달라지면 바뀐다', () => {
  const mesh = meshOf(CONVEYOR);
  const base = lookOfMesh(mesh);

  it('정점 하나를 1 mm 옮기면 다르다', () => {
    expect(lookOfMesh(nudged(mesh, 0.001))).not.toBe(base);
  });

  // 계산 순서만 바꿔도 생기는 차이다. 그림은 같다.
  it('0.01 mm 의 차이는 같다', () => {
    // 첫 정점의 x 가 반올림의 경계(0.05 mm)에 걸려 있으면 이 건이 뜻이 없다.
    const scaled = mesh.positions[0] * 1e4;
    expect(Math.abs(scaled - Math.round(scaled))).toBeLessThan(0.3);

    expect(lookOfMesh(nudged(mesh, 0.00001))).toBe(base);
  });

  it('법선이 달라지면 다르다', () => {
    const normals = new Float32Array(mesh.normals);
    normals[0] += 0.01;

    expect(lookOfMesh({...mesh, normals})).not.toBe(base);
  });

  it('재질 구간이 달라지면 다르다', () => {
    const groups = mesh.groups.map((group, index) =>
      index === 0 ? {...group, material: 'warning' as const} : group
    );
    expect(mesh.groups[0].material).not.toBe('warning');

    expect(lookOfMesh({...mesh, groups})).not.toBe(base);
  });

  it('parametricMaterial 이 만든 재질이 달라지면 다르다', () => {
    tweak.doubleSided = true;
    try {
      expect(lookOfMesh(mesh)).not.toBe(base);
    } finally {
      tweak.doubleSided = false;
    }
    expect(lookOfMesh(mesh)).toBe(base);
  });

  // three 를 올리면 같은 재질 · 조명도 다르게 그려질 수 있다.
  it('three 의 판이 다르면 다르다', () => {
    expect(lookOfMesh(mesh, {three: '0'})).not.toBe(base);
  });

  // 썸네일을 그리는 코드(`asset-thumbnail.ts`)를 고쳐 그림이 달라지면 판을 올린다.
  it('썸네일 설정의 판이 다르면 다르다', () => {
    expect(THUMBNAIL_STYLE.revision).toBeGreaterThanOrEqual(1);
    const style = {...THUMBNAIL_STYLE, revision: THUMBNAIL_STYLE.revision + 1};

    expect(lookOfMesh(mesh, {style})).not.toBe(base);
  });

  it('쓰인 재질의 색을 바꾸면 다르다', () => {
    const used = mesh.groups[0].material;
    const repainted = lookOfMesh(mesh, {
      materialOf: key =>
        key === used ? {...materialLook(key), color: '#ff00ff'} : materialLook(key),
    });

    expect(repainted).not.toBe(base);
  });

  // 메시가 쓰지 않는 재질은 이 에셋의 그림에 닿지 않는다. 재질 하나를 고쳐도 그 재질을 쓴 에셋만 다시 굽는다.
  it('쓰지 않는 재질의 색을 바꿔도 같다', () => {
    const usedKeys = new Set(mesh.groups.map(group => group.material));
    expect(usedKeys.has('foliage')).toBe(false);
    const repainted = lookOfMesh(mesh, {
      materialOf: key =>
        key === 'foliage'
          ? {...materialLook(key), color: '#ff00ff'}
          : materialLook(key),
    });

    expect(repainted).toBe(base);
  });

  it('썸네일 설정을 바꾸면 다르다', () => {
    const style = {
      ...THUMBNAIL_STYLE,
      camera: {...THUMBNAIL_STYLE.camera, fov: THUMBNAIL_STYLE.camera.fov + 1},
    };

    expect(lookOfMesh(mesh, {style})).not.toBe(base);
    expect(lookOfMesh(mesh, {style: {...THUMBNAIL_STYLE}})).toBe(base);
  });

  // 썸네일은 메시와 재질만 그린다. 화면 사각형(그림을 거는 자리)과 환경(하늘 · 지면)은 씬에서만 쓴다.
  it('화면 · 환경만 다른 두 메시의 표지는 같다', () => {
    const screens = [
      {id: 'front', center: [0, 1, 0], normal: [0, 0, 1], width: 1, height: 0.5},
    ] as unknown as MeshData['screens'];
    const environment = {
      interior: {ambient: 0.4},
    } as unknown as MeshData['environment'];

    expect(lookOfMesh({...mesh, screens})).toBe(base);
    expect(lookOfMesh({...mesh, environment})).toBe(base);
  });

  // 기준점(로봇의 작업점 등)은 그리지 않는다.
  it('기준점이 달라져도 같다', () => {
    const anchors = {tcp: {at: [1, 2, 3], forward: [0, 0, 1]}} as const;

    expect(lookOfMesh({...mesh, anchors})).toBe(base);
  });
});

describe('materialLook', () => {
  // 재질 표의 값이 아니라 `parametricMaterial` 이 만든 결과다. 그 함수가 더하는 속성(투명 · 깊이 쓰기)도 들어 있다.
  it('three 재질의 JSON 에서 만들 때마다 달라지는 것을 뺀 값이다', () => {
    const glass = materialLook('glass');

    expect(glass).toMatchObject({
      type: 'MeshStandardMaterial',
      color: 0x7dd3fc,
      metalness: 0.1,
      roughness: 0.1,
      opacity: 0.45,
      transparent: true,
      depthWrite: false,
    });
    expect(glass).not.toHaveProperty('uuid');
    expect(glass).not.toHaveProperty('metadata');
    expect(materialLook('led')).toMatchObject({emissiveIntensity: 1.4});
    expect(materialLook('glass')).toEqual(glass);
  });
});
