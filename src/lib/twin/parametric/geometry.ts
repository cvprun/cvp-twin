/**
 * MeshData → three 지오메트리 어댑터.
 *
 * three 를 인자로 주입받는다(`lib/modeler/primitives.ts` 와 같은 규약) — 이 모듈이
 * three 를 import 하면 카탈로그 화면이 3D 청크를 통째로 끌고 온다.
 */
import type {MeshData} from '@/lib/twin/parametric/types';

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
