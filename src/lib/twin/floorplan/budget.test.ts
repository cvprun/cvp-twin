import {describe, expect, it} from 'vitest';

import {serializeTwinDocument, type TwinNode} from '@/lib/twin/document';
import {
  DEFAULT_FLOORPLAN_OPTIONS,
  floorplanToNodes,
  type Floorplan,
} from '@/lib/twin/floorplan';
import {buildParametric} from '@/lib/twin/parametric';

/**
 * 큰 도면 하나가 씬 예산 안에 드는가.
 *
 * 브라우저 프레임률은 여기서 잴 수 없다(수동 검증 §17-2 의 몫이다). 대신 그
 * 프레임률을 결정하는 두 값을 고정한다 — **문서 크기**(서버 CHECK 가 4 MiB 에서
 * 거절한다)와 **정점 수**(드로우콜과 GPU 메모리가 여기서 온다).
 */
function bigPlan(wallCount: number): Floorplan {
  // 20 m 짜리 방을 격자로 늘어놓은 도면. 실제 공장동 도면의 규모다.
  const perRow = Math.ceil(Math.sqrt(wallCount));
  const walls = Array.from({length: wallCount}, (_, i) => {
    const row = Math.floor(i / perRow);
    const col = i % perRow;
    const x = col * 6;
    const y = row * 6;
    return {
      a: [x, y] as const,
      b: [x + 5.8, y] as const,
      thickness: 0.15,
      // 셋 중 하나는 문이 달린다 — 개구부가 있는 벽이 정점이 더 많다.
      opening:
        i % 3 === 0 ? ({kind: 'door', offset: 2.9, width: 0.9} as const) : undefined,
    };
  });

  return {
    walls,
    columns: Array.from({length: 100}, (_, i) => ({
      center: [(i % 10) * 6, Math.floor(i / 10) * 6] as const,
      profile: 'round' as const,
      size: 0.4,
    })),
    slab: {center: [60, 60], length: 140, width: 140},
    unassigned: [],
  };
}

function vertexCount(nodes: readonly TwinNode[]): number {
  let total = 0;
  for (const node of nodes) {
    const source = node.source as {
      kind: string;
      builderId?: string;
      params?: Record<string, number | boolean | string>;
    };
    if (source.kind !== 'parametric' || !source.builderId) {
      continue;
    }
    const mesh = buildParametric(source.builderId, source.params ?? {});
    total += (mesh?.positions.length ?? 0) / 3;
  }
  return total;
}

describe('큰 도면 예산', () => {
  const {nodes} = floorplanToNodes(bigPlan(2000), DEFAULT_FLOORPLAN_OPTIONS);

  it('벽 2,000 + 기둥 100 + 슬래브가 노드 상한 안에 든다', () => {
    expect(nodes.length).toBe(2101);
  });

  // 서버가 4 MiB 에서 거절한다. 상한에 가까우면 저장이 실패하는데, 그때
  // 사용자는 배치를 통째로 잃는다.
  it('문서가 1 MiB 를 넘지 않는다', () => {
    const bytes = new TextEncoder().encode(
      JSON.stringify(serializeTwinDocument(nodes))
    ).length;

    expect(bytes).toBeLessThan(1024 * 1024);
  });

  // 드로우콜은 노드 수가 정하고, GPU 메모리는 정점 수가 정한다. 벽 하나가
  // 4천 정점(빌더 테스트의 상한)이면 2,000장은 800만 정점이 되는데, 실제
  // 파라미터에서는 그 근처에도 가지 않아야 한다.
  it('정점 합계가 100만 미만이다', () => {
    expect(vertexCount(nodes)).toBeLessThan(1_000_000);
  });
});
