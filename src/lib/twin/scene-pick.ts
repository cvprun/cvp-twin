/**
 * 트윈 씬에서 레이가 맞힌 노드를 고른다.
 *
 * 포인터 클릭(`TwinCanvas`)과 헤드셋 컨트롤러 레이(`immersive-rig.ts`)가 같은 함수를
 * 쓴다 — 두 경로가 따로 올라가면 "클릭은 되는데 레이는 안 잡히는 설비" 가 생긴다.
 *
 * three 는 타입으로만 안다. `Raycaster` 는 호출측이 만들어 넘긴다.
 */

import type {Vec3} from '@/lib/modeler/types';

import type {Object3D, Raycaster} from 'three';

/** 레이가 맞힌 노드. `point` 는 월드 좌표다. */
export interface TwinPick {
  nodeId: string;
  point: Vec3;
}

/**
 * GLB 는 여러 메시라 맞은 것이 자식일 수 있다 — 노드 id 를 들고 있는 조상까지
 * 올라가야 선택이 성립한다. 숨긴 그룹과 `noBounds` 보조 오브젝트(프러스텀 선·
 * 텔레포트 링)는 `raycast` 가 비어 있어 애초에 맞지 않는다.
 */
export function pickNode(
  raycaster: Raycaster,
  groups: Iterable<Object3D>
): TwinPick | null {
  const roots = Array.from(groups).filter(group => group.visible);
  const hit = raycaster.intersectObjects(roots, true)[0];
  let object: Object3D | null = hit?.object ?? null;
  while (object && object.userData.nodeId === undefined) {
    object = object.parent;
  }
  const nodeId = object?.userData.nodeId as string | undefined;
  if (!hit || !nodeId) {
    return null;
  }
  return {nodeId, point: [hit.point.x, hit.point.y, hit.point.z]};
}
