import {describe, expect, it} from 'vitest';

import {getParametricBuilder} from '@/lib/twin/parametric';
import {defaultParams} from '@/lib/twin/parametric/default-params';
import {
  LOOK_LENGTH,
  lookOf,
  lookOfMesh,
  materialLook,
} from '@/lib/twin/parametric/look.testing';
import type {MeshData, ParametricBuilder} from '@/lib/twin/parametric/types';
import {THUMBNAIL_STYLE} from '@/lib/twin/thumbnail-style';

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

  // 기준점(로봇의 작업점 등)은 그리지 않는다.
  it('기준점이 달라져도 같다', () => {
    const anchors = {tcp: {at: [1, 2, 3], forward: [0, 0, 1]}} as const;

    expect(lookOfMesh({...mesh, anchors})).toBe(base);
  });
});

describe('materialLook', () => {
  it('재질이 그림에 주는 값 넷을 낸다', () => {
    expect(materialLook('glass')).toEqual({
      color: '#7dd3fc',
      surface: {metalness: 0.1, roughness: 0.1},
      emissive: null,
      opacity: 0.45,
    });
    expect(materialLook('led').emissive).toBe(1.4);
  });
});
