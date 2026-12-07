import type * as TThree from 'three';

/**
 * 받은 GLB 장면을 노드마다 쓸 복제본으로 만든다. 스킨 메시(뼈대가 있는 모델)를 `clone(true)` 로 복제하면 뼈가 원본
 * 장면의 것으로 남아, 복제본을 노드에 붙여도 노드의 위치 · 회전 · 배율을 받지 않고 원본 자리 · 원본 크기로 그려진다.
 * 스킨 메시가 있으면 three 의 `SkeletonUtils.clone` 이 뼈까지 새로 잇는다.
 */
export async function cloneScene(scene: TThree.Object3D): Promise<TThree.Object3D> {
  let skinned = false;
  scene.traverse(child => {
    if ((child as TThree.SkinnedMesh).isSkinnedMesh) {
      skinned = true;
    }
  });
  if (!skinned) {
    return scene.clone(true);
  }
  const {clone} = await import('three/addons/utils/SkeletonUtils.js');
  return clone(scene);
}
