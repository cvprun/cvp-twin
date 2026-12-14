import {useMemo} from 'react';

import type {TwinNode} from '@/lib/twin/document';
import type {TwinValueMap} from '@/lib/twin/provider';
import {
  nodeAnimations,
  nodeReadings,
  statusEmissiveOf,
  type TwinNodeAnimation,
  type TwinNodeReading,
} from '@/lib/twin/readings';
import type {TwinBinding} from '@/types/twin';

export interface TwinReadingsSource {
  /** 지금 그리는 값(`useTwinTimeline` 의 `snapshot.values`). */
  values: TwinValueMap;
  /** 끊긴 채널의 값 키. 실시간일 때만 준다. */
  staleKeys?: ReadonlySet<string>;
}

export interface TwinReadings {
  /** 바인딩마다 규칙을 적용한 읽기(상태 덮개 · 헤드셋 패널 · 옆 칸). */
  readings: readonly TwinNodeReading[];
  /** 노드의 상태 발광(캔버스의 `statusEmissive`). */
  statusEmissive: Record<string, number>;
  /** 노드의 움직임(캔버스의 `animation`). */
  animation: Record<string, TwinNodeAnimation>;
}

/**
 * 지금 그리는 값으로 노드의 읽기 · 상태 발광 · 움직임을 계산한다(`core` 의 순수 함수). 값이 바뀔 때만 다시
 * 계산한다. 시간이 굴리는 부분(흐름 표시자)은 캔버스의 프레임 루프가 맡는다 — 여기서 프레임마다 상태를 갱신하면
 * React 가 초당 60번 씬 전체를 다시 조정한다.
 */
export function useTwinReadings(
  nodes: readonly TwinNode[],
  bindings: readonly TwinBinding[],
  {values, staleKeys}: TwinReadingsSource
): TwinReadings {
  const readings = useMemo(
    () => nodeReadings(nodes, bindings, values, staleKeys),
    [bindings, nodes, values, staleKeys]
  );
  const statusEmissive = useMemo(() => statusEmissiveOf(readings), [readings]);
  const animation = useMemo(
    () => nodeAnimations(nodes, bindings, values),
    [bindings, nodes, values]
  );
  return {readings, statusEmissive, animation};
}
