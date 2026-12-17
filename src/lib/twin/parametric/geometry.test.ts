import * as THREE from 'three';
import {describe, expect, it} from 'vitest';

import {
  materialOrder,
  parametricMaterial,
  toBufferGeometry,
} from '@/lib/twin/parametric/geometry';
import {MATERIAL_COLORS} from '@/lib/twin/parametric/materials';
import type {MeshData} from '@/lib/twin/parametric/types';

/** 삼각형 셋 — 앞의 둘은 steel, 셋째는 glass 다. */
const MESH: MeshData = {
  positions: new Float32Array(27).map((_, index) => index / 10),
  normals: new Float32Array(27).fill(0).map((_, index) => (index % 3 === 1 ? 1 : 0)),
  groups: [
    {start: 0, count: 6, material: 'steel'},
    {start: 6, count: 3, material: 'glass'},
  ],
};

describe('materialOrder', () => {
  it('처음 나온 차례로, 겹치지 않게 늘어놓는다', () => {
    expect(
      materialOrder({
        ...MESH,
        groups: [
          {start: 0, count: 3, material: 'glass'},
          {start: 3, count: 3, material: 'steel'},
          {start: 6, count: 3, material: 'glass'},
        ],
      })
    ).toEqual(['glass', 'steel']);
  });
});

describe('toBufferGeometry', () => {
  it('정점 · 법선 속성과 재질 차례의 그룹을 단다', () => {
    const geometry = toBufferGeometry(THREE, MESH);

    expect(geometry.getAttribute('position').array).toBe(MESH.positions);
    expect(geometry.getAttribute('position').itemSize).toBe(3);
    expect(geometry.getAttribute('normal').array).toBe(MESH.normals);
    expect(geometry.groups).toEqual([
      {start: 0, count: 6, materialIndex: 0},
      {start: 6, count: 3, materialIndex: 1},
    ]);
    expect(geometry.boundingSphere).not.toBeNull();
  });
});

describe('parametricMaterial', () => {
  it('재질 표의 색 · 표면을 쓴다', () => {
    const material = parametricMaterial(THREE, 'steel');

    expect(`#${material.color.getHexString()}`).toBe(
      MATERIAL_COLORS.steel.toLowerCase()
    );
    expect(material.transparent).toBe(false);
    expect(material.userData.lamp).toBeUndefined();
  });

  // 상태색(`setEmissive`)이 이 표시를 보고 건너뛴다. 알람 때마다 조명이 꺼졌다 켜지지 않는다.
  it('스스로 빛나는 재질은 자기 색으로 빛나고 userData.lamp 를 단다', () => {
    const material = parametricMaterial(THREE, 'led');

    expect(material.userData.lamp).toBe(true);
    expect(material.emissive.getHex()).toBe(material.color.getHex());
    expect(material.emissiveIntensity).toBeGreaterThan(0);
  });

  // 비치는 면이 깊이를 쓰면 같은 메시 안의 뒤쪽 파트가 유리에 가려 사라진다.
  it('비치는 재질은 투명하고 깊이를 쓰지 않는다', () => {
    const material = parametricMaterial(THREE, 'glass');

    expect(material.transparent).toBe(true);
    expect(material.opacity).toBeLessThan(1);
    expect(material.depthWrite).toBe(false);
  });

  it('부를 때마다 새 재질이다(노드마다 하이라이트가 갈린다)', () => {
    expect(parametricMaterial(THREE, 'steel')).not.toBe(
      parametricMaterial(THREE, 'steel')
    );
  });
});
