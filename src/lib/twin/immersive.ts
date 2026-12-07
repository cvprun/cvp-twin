/**
 * 현장 몰입(1인칭 · VR)의 시작점 — 어느 캐릭터 자리에서, 어느 방향을 보며, 어느 높이로.
 *
 * 몰입은 씬 문서를 바꾸지 않는다. 시작 위치는 `person` 노드의 참조이고, 노드의
 * 위치·yaw·키가 곧 리그의 위치·yaw·눈높이다. 그래서 서버·DB 변경이 없고, 캐릭터를
 * 옮기면 다음 진입이 그 자리에서 시작한다.
 *
 * 로드맵: `app.cvp.run/docs/plans/twin-immersive-site-roadmap.md`
 */

import type {Vec3} from '@/lib/modeler/types';
import type {TwinNode} from '@/lib/twin/document';
import {getParametricBuilder} from '@/lib/twin/parametric';
import {personEyeHeight} from '@/lib/twin/parametric/builders/humanoid';
import type {TwinBinding} from '@/types/twin';

/** 페이지가 들고 캔버스가 따라가는 몰입 상태. `null` 이면 궤도 카메라다. */
export interface TwinImmersiveState {
  mode: 'desktop' | 'vr';
  /** 시작 위치가 되는 `person` 노드. `null` 은 씬 원점. */
  avatarId: string | null;
  /** 캐릭터가 걷는 대로 시점이 따라간다(`position` 바인딩이 있을 때만 뜻이 있다). */
  follow: boolean;
}

/** 몰입을 나가는 이유. 페이지가 상태를 비우는 트리거다. */
export type TwinImmersiveExitReason = 'user' | 'session-end';

/** 리그를 세울 자리. */
export interface SpawnPose {
  /** 리그 원점(발바닥), m. */
  position: Vec3;
  /** 리그 `rotation.y`(rad). 카메라 −Z 가 이 방향을 본다. */
  yaw: number;
  /** 눈높이(m). VR 은 `local-floor` 가 실측을 주므로 데스크톱·폴백에서만 쓴다. */
  eyeHeight: number;
}

const DEG2RAD = Math.PI / 180;
const DEFAULT_STATURE = 1.75;
/** 사람 캐릭터의 걷기 채널 이름(`HUMANOID_ANIM`). */
const TRAVEL_SLOT = 'position';

/** 사람 캐릭터인가 — 레지스트리의 `person` 카테고리로 판정한다. */
export function isPersonNode(node: TwinNode): boolean {
  return (
    node.source.kind === 'parametric' &&
    getParametricBuilder(node.source.builderId)?.category === 'person'
  );
}

/** 아바타로 고를 수 있는 노드 — 보이는 사람 캐릭터. 씬 순서 그대로. */
export function avatarCandidates(nodes: readonly TwinNode[]): TwinNode[] {
  return nodes.filter(node => node.visible && isPersonNode(node));
}

/** 캐릭터의 키(m). 파라미터가 없거나 이상하면 기본 체격. */
export function avatarStature(node: TwinNode): number {
  if (node.source.kind !== 'parametric') {
    return DEFAULT_STATURE;
  }
  const value = node.source.params.stature;
  return typeof value === 'number' && Number.isFinite(value) && value > 0
    ? value
    : DEFAULT_STATURE;
}

/** 이 캐릭터가 걷는 노드인가(`position` 슬롯에 바인딩이 있다). */
export function hasTravelBinding(
  bindings: readonly TwinBinding[],
  nodeId: string
): boolean {
  return bindings.some(
    binding => binding.nodeId === nodeId && binding.slot === TRAVEL_SLOT
  );
}

/**
 * 노드 자리에 리그를 세운다.
 *
 * - 위치는 `TwinCanvas` 의 travel 적용식과 같다: 노드 위치 + 로컬 +X 로 `travel` m.
 * - yaw 는 노드 yaw − 90°. 카메라는 −Z 를 보고 캐릭터는 +X 를 보므로, 카메라 −Z
 *   (−sin yaw, 0, −cos yaw) 가 노드 +X (cos φ, 0, −sin φ) 와 같으려면 yaw = φ − π/2.
 * - 눈높이는 키의 0.93 배(`personEyeHeight`)에 노드 y 스케일을 곱한다.
 */
export function spawnFromNode(node: TwinNode, travel = 0): SpawnPose {
  const phi = node.rotation[1] * DEG2RAD;
  return {
    position: [
      node.position[0] + Math.cos(phi) * travel,
      node.position[1],
      node.position[2] - Math.sin(phi) * travel,
    ],
    yaw: phi - Math.PI / 2,
    eyeHeight: personEyeHeight(avatarStature(node)) * node.scale[1],
  };
}

/** 사람이 없는 씬의 시작점 — 원점에서 +X 를 본다(캐릭터 규약과 같은 정면). */
export const ORIGIN_SPAWN: SpawnPose = {
  position: [0, 0, 0],
  yaw: -Math.PI / 2,
  eyeHeight: personEyeHeight(DEFAULT_STATURE),
};
