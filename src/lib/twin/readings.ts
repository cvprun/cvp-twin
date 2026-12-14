/**
 * 뷰어의 표시 계산. 노드 · 바인딩 · 값에서 읽기 · 상태색 · 움직임 · 값 패널의 줄을 만든다. 값이 어디서 왔는지(실시간 ·
 * 되감기 · What-if) 모른 채 같은 결과를 낸다. React · three 를 쓰지 않아 `core` 에서 낸다.
 */
import {
  flowSpeed,
  hasTravelInput,
  paramOverrides,
  travelOffset,
  type AnimInput,
} from '@/lib/twin/animation';
import {
  evaluateBinding,
  parseDisplayRules,
  worstStatus,
  type TwinStatus,
} from '@/lib/twin/binding';
import type {TwinNode} from '@/lib/twin/document';
import {valueKey, type TwinValueMap} from '@/lib/twin/provider';
import {isMediaBinding} from '@/lib/twin/screen-media';
import type {TwinBindingInput, TwinValueTarget} from '@/types/twin';

/** 바인딩 하나에 규칙을 적용한 읽기. 상태 덮개 · 옆 칸 · 몰입 패널이 그린다. */
export interface TwinNodeReading {
  nodeId: string;
  nodeName: string;
  slot: string;
  status: TwinStatus;
  label: string;
  /** 값이 끊겼다. 마지막 값을 그리되 상태는 `unknown` 이다(D16). */
  stale?: boolean;
}

/** 노드 하나의 움직임. 캔버스가 받는다(`TwinCanvas` 의 `animation`). */
export interface TwinNodeAnimation {
  /** 빌더 파라미터 덮어쓰기(관절각·행정). 지오메트리를 다시 만든다. */
  params?: Record<string, number | boolean | string>;
  /** 흐름 표시자 속도(m/s). 0 이면 표시자를 숨긴다. */
  flow?: number;
  /** 로컬 +X 방향 이동(m). */
  travel?: number;
}

/** 값 바인딩 한 줄. 값 패널이 그리는 데 필요한 것만이다. */
export interface TwinValueBindingEntry {
  /** 값 키(`nodeId::slot`). */
  key: string;
  /** 채널의 별칭 키. REST · CLI 가 쓰는 이름이고 쓰기도 이 키로 한다. */
  channel: string;
  nodeId: string;
  nodeName: string;
  slot: string;
  target: TwinValueTarget;
}

/** 상태색을 three 가 쓰는 정수 hex 로. 0 은 "발광 없음"이다. */
export const STATUS_EMISSIVE: Readonly<Record<TwinStatus, number>> = {
  ok: 0x16a34a,
  warn: 0xf59e0b,
  alarm: 0xef4444,
  unknown: 0x000000,
};

type NamedNode = Pick<TwinNode, 'id' | 'name'>;

function nodeNames(nodes: readonly NamedNode[]): Map<string, string> {
  return new Map(nodes.map(node => [node.id, node.name]));
}

/**
 * 바인딩마다 규칙을 적용한 읽기. 뷰어의 모든 표시가 여기서 갈린다. 화면 이미지 바인딩은 값이 없어 읽기에 넣지 않는다
 * (넣으면 '—' 가 상태 목록에 남는다). `staleKeys` 의 값 키는 마지막 값을 그리되 상태를 모름(`unknown`)으로 둔다.
 * 끊김은 실시간 값에만 있으므로 되감기 · What-if 에서는 넘기지 않는다.
 */
export function nodeReadings(
  nodes: readonly NamedNode[],
  bindings: readonly TwinBindingInput[],
  values: Readonly<TwinValueMap>,
  staleKeys?: ReadonlySet<string>
): TwinNodeReading[] {
  const names = nodeNames(nodes);
  return bindings
    .filter(binding => !isMediaBinding(binding.kind))
    .map(binding => {
      const key = valueKey(binding.nodeId, binding.slot);
      const reading = evaluateBinding(values[key], parseDisplayRules(binding.rules));
      const stale = staleKeys?.has(key) ?? false;
      return {
        nodeId: binding.nodeId,
        nodeName: names.get(binding.nodeId) ?? binding.nodeId,
        slot: binding.slot,
        status: stale ? ('unknown' as const) : reading.status,
        label: reading.label,
        ...(stale ? {stale} : {}),
      };
    });
}

/** 노드별 발광 색. 노드 하나의 상태는 그 노드가 문 채널 중 가장 나쁜 것이다. 읽기가 없는 노드는 없다. */
export function statusEmissiveOf(
  readings: readonly Pick<TwinNodeReading, 'nodeId' | 'status'>[]
): Record<string, number> {
  const byNode = new Map<string, TwinStatus[]>();
  for (const reading of readings) {
    const list = byNode.get(reading.nodeId) ?? [];
    list.push(reading.status);
    byNode.set(reading.nodeId, list);
  }
  const out: Record<string, number> = {};
  for (const [nodeId, statuses] of byNode) {
    out[nodeId] = STATUS_EMISSIVE[worstStatus(statuses)];
  }
  return out;
}

/**
 * 노드마다의 움직임(파라미터 · 흐름 · 이동). 값이 바뀔 때만 부른다. 시간이 굴리는 부분(흐름 표시자의 위상)은 캔버스의
 * 프레임 루프가 맡는다. 바인딩이 없는 노드와 움직일 것이 없는 노드는 결과에 없다.
 */
export function nodeAnimations(
  nodes: readonly TwinNode[],
  bindings: readonly TwinBindingInput[],
  values: Readonly<TwinValueMap>
): Record<string, TwinNodeAnimation> {
  const inputsByNode = new Map<string, AnimInput[]>();
  for (const binding of bindings) {
    const rules = parseDisplayRules(binding.rules);
    const list = inputsByNode.get(binding.nodeId) ?? [];
    list.push({
      slot: binding.slot,
      value: values[valueKey(binding.nodeId, binding.slot)] ?? null,
      min: rules.min,
      max: rules.max,
    });
    inputsByNode.set(binding.nodeId, list);
  }

  const out: Record<string, TwinNodeAnimation> = {};
  for (const node of nodes) {
    const inputs = inputsByNode.get(node.id) ?? [];
    if (inputs.length === 0) {
      continue;
    }
    const params = paramOverrides(node, inputs) ?? undefined;
    const flow = flowSpeed(inputs, node);
    const travel = travelOffset(inputs, node);
    // `travel` 을 물린 노드는 값이 0 이어도 기록을 남긴다. 캔버스는 "기록이 없다" 를 순찰(`patrol`)을 돌려도 좋다는
    // 뜻으로 읽으므로, 멈춰 선 AGV(값 0)와 아직 아무것도 물리지 않은 AGV 가 갈려야 한다.
    const wired = hasTravelInput(inputs, node);
    if (params || flow !== 0 || travel !== 0 || wired) {
      out[node.id] = {params, flow, travel: wired ? travel : undefined};
    }
  }
  return out;
}

/** 값 패널의 줄. 값 바인딩(`kind: 'value'`)만 바인딩 순서대로 싣는다. */
export function valueEntriesOf(
  nodes: readonly NamedNode[],
  bindings: readonly TwinBindingInput[]
): TwinValueBindingEntry[] {
  const names = nodeNames(nodes);
  return bindings.flatMap(binding =>
    binding.kind === 'value'
      ? [
          {
            key: valueKey(binding.nodeId, binding.slot),
            channel: binding.key,
            nodeId: binding.nodeId,
            nodeName: names.get(binding.nodeId) ?? binding.nodeId,
            slot: binding.slot,
            target: binding.target,
          },
        ]
      : []
  );
}
