/**
 * MeshData → three 지오메트리 어댑터.
 *
 * three 를 인자로 주입받는다(`lib/modeler/primitives.ts` 와 같은 규약) — 이 모듈이
 * three 를 import 하면 카탈로그 화면이 3D 청크를 통째로 끌고 온다.
 */
import {
  MATERIAL_COLORS,
  MATERIAL_EMISSIVE,
  MATERIAL_OPACITY,
  MATERIAL_SURFACE,
} from '@/lib/twin/parametric/materials';
import type {MaterialKey, MeshData} from '@/lib/twin/parametric/types';

import type * as THREE from 'three';

/**
 * 재질 그룹을 three 의 그룹으로 옮긴다. 그룹 순서가 곧 머티리얼 배열의 순서라,
 * 호출자는 같은 순서로 머티리얼을 만들어 넘겨야 한다 —
 * {@link materialOrder} 가 그 순서를 돌려준다.
 */
export function toBufferGeometry(
  THREE_: typeof THREE,
  mesh: MeshData
): THREE.BufferGeometry {
  const geometry = new THREE_.BufferGeometry();
  geometry.setAttribute('position', new THREE_.BufferAttribute(mesh.positions, 3));
  geometry.setAttribute('normal', new THREE_.BufferAttribute(mesh.normals, 3));

  const order = materialOrder(mesh);
  mesh.groups.forEach(group => {
    geometry.addGroup(group.start, group.count, order.indexOf(group.material));
  });

  geometry.computeBoundingSphere();
  return geometry;
}

/** 메시가 쓰는 재질을 처음 등장 순서로 나열한다. 중복은 한 번만. */
export function materialOrder(mesh: MeshData) {
  return [...new Set(mesh.groups.map(group => group.material))];
}

/**
 * 재질 키 하나의 three 재질. 뷰어와 썸네일이 같은 함수를 써야 카드에서 본 설비와 씬에 놓은 설비가 같은 물건으로
 * 보인다.
 *
 * 스스로 빛나는 재질(`lamp` · `led`)은 `userData.lamp` 표시를 단다 — 상태색(`setEmissive`)이 그 표시를 보고
 * 건너뛴다.
 */
export function parametricMaterial(
  THREE_: typeof THREE,
  key: MaterialKey
): THREE.MeshStandardMaterial {
  const surface = MATERIAL_SURFACE[key];
  const material = new THREE_.MeshStandardMaterial({
    color: MATERIAL_COLORS[key],
    metalness: surface.metalness,
    roughness: surface.roughness,
  });
  const emissive = MATERIAL_EMISSIVE[key];
  if (emissive !== undefined) {
    material.emissive.set(MATERIAL_COLORS[key]);
    material.emissiveIntensity = emissive;
    material.userData.lamp = true;
  }
  const opacity = MATERIAL_OPACITY[key];
  if (opacity !== undefined) {
    material.transparent = true;
    material.opacity = opacity;
    // 비치는 면이 깊이를 쓰면 같은 메시 안의 뒤쪽 파트(운전석 · 계기)가 유리에 가려 사라진다.
    material.depthWrite = false;
  }
  return material;
}
