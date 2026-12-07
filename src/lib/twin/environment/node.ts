/**
 * `environment` 카테고리 노드 판정.
 *
 * 이 카테고리 노드에는 네 가지 규약이 붙는다.
 *
 * 1. **빌더당 씬에 하나** — 하늘이 둘이면 어느 쪽 태양을 믿을지 정할 수 없다.
 * 2. **원점 고정** — 하늘·지면은 씬 전체에 거는 것이라 위치가 없다(변형 UI 없음).
 * 3. **뷰포트 피킹 제외** — 지평선까지 덮는 바닥이 클릭을 잡으면 빈 곳 클릭이
 *    전부 바닥 선택이 된다. 선택은 씬 트리에서만 한다.
 * 4. **맞춤 경계 제외** — 수백 m 짜리 하늘·원경이 경계에 들어가면 "선택 맞춤" 이
 *    설비가 아니라 하늘에 맞춰진다.
 *
 * 위치가 있는 것(공장동 셸·수목·도로·지붕·등기구)은 `environment` 가 아니라
 * `infrastructure` 다 — 여러 개를 놓고 옮겨야 하기 때문이다. 그런 노드도
 * `EnvironmentSpec.interior` 는 낼 수 있고, 파생(`derive.ts`)은 카테고리가 아니라
 * 명세 유무로 훑는다.
 */
import type {TwinNode} from '@/lib/twin/document';
import {getParametricBuilder} from '@/lib/twin/parametric';
import type {ParametricBuilder} from '@/lib/twin/parametric/types';
import type {TwinAssetCategory} from '@/types/twin';

export const ENVIRONMENT_CATEGORY: TwinAssetCategory = 'environment';

/** 노드에서 빌더를 찾는 함수. 테스트가 레지스트리 없이 돌 수 있게 주입받는다. */
export type BuilderLookup = (id: string) => ParametricBuilder | undefined;

/** 노드가 물고 있는 파라메트릭 빌더. 파라메트릭이 아니면 undefined. */
export function builderOf(
  node: TwinNode,
  lookup: BuilderLookup = getParametricBuilder
): ParametricBuilder | undefined {
  return node.source.kind === 'parametric' ? lookup(node.source.builderId) : undefined;
}

/** `environment` 카테고리 노드인가. 위 규약 네 가지가 걸리는 판정 지점이다. */
export function isEnvironmentNode(
  node: TwinNode,
  lookup: BuilderLookup = getParametricBuilder
): boolean {
  return builderOf(node, lookup)?.category === ENVIRONMENT_CATEGORY;
}

/**
 * 문서에 이미 놓인 환경 빌더 id 들. 에셋 브라우저가 "배치됨" 으로 막는 근거다 —
 * 하늘이 둘이면 뒤엣것이 조용히 무시되므로, 놓기 전에 막는 편이 정직하다.
 */
export function placedEnvironmentBuilderIds(
  nodes: readonly TwinNode[],
  lookup: BuilderLookup = getParametricBuilder
): Set<string> {
  const out = new Set<string>();
  for (const node of nodes) {
    if (node.source.kind === 'parametric' && isEnvironmentNode(node, lookup)) {
      out.add(node.source.builderId);
    }
  }
  return out;
}
