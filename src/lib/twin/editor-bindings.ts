/**
 * 편집기의 바인딩 판정. 행 배지 · 서브탭의 요약과 저장 전 검사, 저장할 때 지운 노드의 바인딩을 떨구는 일을 한다.
 * React · host 를 쓰지 않아 `core` 에서 낸다.
 */
import {isTargetComplete} from '@/lib/twin/binding';
import type {TwinNode} from '@/lib/twin/document';
import {channelKeyProblems} from '@/lib/twin/values';
import type {TwinBindingInput} from '@/types/twin';

/** 노드 하나의 데이터 연결 요약. 목록 행의 배지와 서브탭이 그린다. */
export interface NodeBindingSummary {
  count: number;
  /** 대상 칸을 다 채우지 않았거나 별칭 키가 틀리거나 겹친 바인딩이 있다. 그대로 저장하면 거절된다. */
  incomplete: boolean;
}

/** 저장하면 host 가 거절할 바인딩(미완성 대상 · 틀리거나 겹친 별칭 키)을 고른다. */
function rejectedBindings<T extends TwinBindingInput>(
  bindings: readonly T[]
): (binding: T) => boolean {
  const keyProblems = channelKeyProblems(bindings);
  return binding =>
    !isTargetComplete(binding.kind, binding.target) || keyProblems.has(binding);
}

/** 노드별 바인딩 수와 미완성 여부. 바인딩이 없는 노드는 없다. 키 겹침은 모든 바인딩을 함께 보고 판정한다. */
export function bindingSummaryOf(
  bindings: readonly TwinBindingInput[]
): Map<string, NodeBindingSummary> {
  const summary = new Map<string, NodeBindingSummary>();
  const rejected = rejectedBindings(bindings);
  for (const binding of bindings) {
    const entry = summary.get(binding.nodeId) ?? {count: 0, incomplete: false};
    entry.count += 1;
    if (rejected(binding)) {
      entry.incomplete = true;
    }
    summary.set(binding.nodeId, entry);
  }
  return summary;
}

/**
 * 씬에 놓인 노드의 바인딩만 남긴다. 문서와 바인딩은 따로 저장되어 아무도 대신 정리해 주지 않으므로, 저장이 지운 노드의
 * 바인딩을 떨구는 유일한 지점이다.
 */
export function liveBindings<T extends TwinBindingInput>(
  nodes: readonly Pick<TwinNode, 'id'>[],
  bindings: readonly T[]
): T[] {
  const placed = new Set(nodes.map(node => node.id));
  return bindings.filter(binding => placed.has(binding.nodeId));
}

/**
 * 저장해도 host 가 바인딩을 거절하지 않는지. 미완성 바인딩 · 틀리거나 겹친 별칭 키는 host 가 통째로 거절하므로(입력
 * 스키마) 문서보다 먼저 본다. 저장은 놓인 노드의 바인딩만 보내므로(`liveBindings`) 그것만 본다.
 */
export function bindingsReadyToSave(
  nodes: readonly Pick<TwinNode, 'id'>[],
  bindings: readonly TwinBindingInput[]
): boolean {
  const sent = liveBindings(nodes, bindings);
  const rejected = rejectedBindings(sent);
  return !sent.some(rejected);
}
