import * as THREE from 'three';
import {describe, expect, it} from 'vitest';

import {cloneScene} from '@/lib/twin/clone-scene';

/** 뼈 하나에 묶인 스킨 메시를 든 장면. */
function riggedScene() {
  const scene = new THREE.Group();
  const bone = new THREE.Bone();
  const geometry = new THREE.BoxGeometry();
  const count = geometry.attributes.position.count;
  geometry.setAttribute(
    'skinIndex',
    new THREE.Uint16BufferAttribute(new Array(count * 4).fill(0), 4)
  );
  geometry.setAttribute(
    'skinWeight',
    new THREE.Float32BufferAttribute(
      new Array(count * 4).fill(0).map((_, i) => (i % 4 === 0 ? 1 : 0)),
      4
    )
  );
  const mesh = new THREE.SkinnedMesh(geometry, new THREE.MeshBasicMaterial());
  mesh.add(bone);
  mesh.bind(new THREE.Skeleton([bone]));
  scene.add(mesh);
  return {scene, bone};
}

function find<T extends THREE.Object3D>(
  root: THREE.Object3D,
  test: (o: THREE.Object3D) => boolean
) {
  let found: T | null = null;
  root.traverse(child => {
    if (!found && test(child)) found = child as T;
  });
  return found as T | null;
}

describe('cloneScene', () => {
  it('스킨 메시의 뼈를 복제본 안의 뼈로 다시 잇는다', async () => {
    const {scene, bone} = riggedScene();

    const copy = await cloneScene(scene);

    const mesh = find<THREE.SkinnedMesh>(
      copy,
      o => (o as THREE.SkinnedMesh).isSkinnedMesh
    )!;
    const copiedBone = find<THREE.Bone>(copy, o => (o as THREE.Bone).isBone)!;
    expect(mesh.skeleton.bones).toEqual([copiedBone]);
    expect(mesh.skeleton.bones[0]).not.toBe(bone);
  });

  it('스킨 메시가 없으면 그대로 깊이 복제한다', async () => {
    const scene = new THREE.Group();
    scene.add(new THREE.Mesh(new THREE.BoxGeometry(), new THREE.MeshBasicMaterial()));

    const copy = await cloneScene(scene);

    expect(copy).not.toBe(scene);
    expect(copy.children).toHaveLength(1);
    expect(copy.children[0]).not.toBe(scene.children[0]);
  });
});
