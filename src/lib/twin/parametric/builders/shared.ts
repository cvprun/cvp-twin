/**
 * 빌더가 파라미터 맵에서 값을 꺼낼 때 쓰는 좁히기 헬퍼.
 *
 * 값이 왜 어긋날 수 있는가: 파라미터는 씬 문서(JSONB)에서 그대로 올라오고,
 * 문서는 손으로 편집되거나 옛 버전에서 넘어온다. 빌더가 NaN 을 그대로 받으면
 * 정점이 NaN 이 되어 설비 하나가 아니라 **드로우콜 전체가 사라진다** —
 * three 가 경계 상자를 계산하지 못해 컬링이 무너지기 때문이다.
 */

import type {ParamDef} from '@/lib/twin/parametric/types';

export function num(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

/**
 * 개수. **최소 1** 로 자른다 — 베이·단·열처럼 "없으면 설비가 아닌" 것들이라,
 * 0 이 들어오면 빈 메시가 되어 노드가 사라진 것처럼 보인다.
 */
export function int(value: unknown, fallback: number): number {
  const n = num(value, fallback);
  return Math.max(1, Math.round(n));
}

/**
 * 0 을 허용하는 개수. 등기구처럼 **없는 것이 뜻이 있는** 파라미터에 쓴다 —
 * 불 꺼진 공장동은 빈 메시가 아니라 어두운 공장동이다.
 */
export function count(value: unknown, fallback: number): number {
  return Math.max(0, Math.round(num(value, fallback)));
}

export function bool(value: unknown, fallback: boolean): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function pick<T extends string>(
  value: unknown,
  options: readonly T[],
  fallback: T
): T {
  return typeof value === 'string' && (options as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
}

/**
 * `travel` 채널을 가진 빌더의 공용 순찰 파라미터.
 *
 * 바인딩이 걸리기 전의 씬은 완전히 정지해 있다 — 설비가 늘어선 사진과 다를 바가
 * 없어, 트윈이 살아 있다는 느낌이 나지 않는다. 순찰은 그 빈자리를 메우는 값 없는
 * 움직임이고, **바인딩이 오면 곧바로 물러난다**(값이 진실이다).
 *
 * 거리를 따로 묻는 이유는 `travelOffset` 이 게이지 범위를 요구하는 것과 같다 —
 * 임의의 기본 거리를 정하면 AGV 가 저작자가 의도한 적 없는 곳까지 간다.
 */
export const PATROL_PARAMS = {
  patrol: {kind: 'boolean', labelKey: 'patrol', default: false},
  patrolDistance: {
    kind: 'number',
    labelKey: 'patrolDistance',
    default: 8,
    min: 1,
    max: 60,
    step: 0.5,
    unit: 'm',
  },
} as const satisfies Record<string, ParamDef>;
