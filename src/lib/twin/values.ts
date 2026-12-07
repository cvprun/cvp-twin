/**
 * 값 채널의 순수 함수. 채널은 별칭 키(`line-1.temp`)로 REST · CLI 에 드러나고, 서버(값 저장소)가 값을 보관한다
 * (docs/plans/twin-values-api-roadmap.md §4.7).
 */
import {valueKey} from '@/lib/twin/provider';
import {TWIN_CHANNEL_KEY_MAX, TWIN_CHANNEL_KEY_PATTERN} from '@/types/twin';
import type {
  TwinBinding,
  TwinBindingInput,
  TwinChannelType,
  TwinChannelValue,
  TwinValueReading,
  TwinValuesSnapshot,
} from '@/types/twin';

/** 키 형식에 맞게 다듬는다: 소문자로, 허용하지 않는 글자는 `-` 로, 겹친 `-` 는 하나로, 앞뒤의 구분 글자는 뗀다. */
function keyPart(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9._-]+/g, '-')
    .replace(/-{2,}/g, '-')
    .replace(/^[._-]+|[._-]+$/g, '');
}

/**
 * 새 값 바인딩의 별칭 키. 노드 이름을 다듬은 것(비면 노드 id, 그것도 비면 `node`) + `.` + 슬롯이다. 이름이 한글뿐인
 * 노드는 노드 id 로 짓는다 — 키는 주소에 실리므로 영숫자만 쓴다. 이미 쓰는 키와 겹치면 `-2` · `-3` 을 붙인다.
 * 결과는 언제나 `TWIN_CHANNEL_KEY_PATTERN` 에 맞고 `TWIN_CHANNEL_KEY_MAX` 를 넘지 않는다.
 */
export function defaultChannelKey(
  nodeName: string,
  nodeId: string,
  slot: string,
  taken: ReadonlySet<string>
): string {
  const node = keyPart(nodeName) || keyPart(nodeId) || 'node';
  const base = `${node}.${keyPart(slot) || 'value'}`;
  for (let n = 1; ; n++) {
    const suffix = n === 1 ? '' : `-${n}`;
    const head = base
      .slice(0, TWIN_CHANNEL_KEY_MAX - suffix.length)
      .replace(/[._-]+$/, '');
    const key = `${head}${suffix}`;
    if (!taken.has(key)) {
      return key;
    }
  }
}

/** 키가 형식에 맞는가. 편집기의 키 입력이 저장 전에 알린다. */
export function isChannelKey(key: string): boolean {
  return key.length <= TWIN_CHANNEL_KEY_MAX && TWIN_CHANNEL_KEY_PATTERN.test(key);
}

/** 채널의 자료형. 처음 값의 자료형이고, 서버는 쓰기를 이 자료형만 받는다(D10). */
export function channelTypeOf(initial: TwinChannelValue): TwinChannelType {
  return typeof initial as TwinChannelType;
}

/** 별칭 키의 문제. 편집기가 그 칸에 알리고 저장을 막는다 — 서버는 같은 까닭으로 400 `invalid_binding` 을 준다. */
export type ChannelKeyProblem = 'invalid' | 'duplicate';

/**
 * 값 바인딩마다 별칭 키의 문제. 같은 키를 쓰는 줄은 모두 표시한다(어느 쪽을 고칠지는 사람이 정한다). 문제가 없는
 * 바인딩은 실리지 않는다. 화면 이미지는 키가 없어 보지 않는다.
 */
export function channelKeyProblems(
  bindings: readonly TwinBindingInput[]
): Map<TwinBindingInput, ChannelKeyProblem> {
  const counts = new Map<string, number>();
  for (const binding of bindings) {
    if (binding.kind === 'value') {
      counts.set(binding.key, (counts.get(binding.key) ?? 0) + 1);
    }
  }
  const problems = new Map<TwinBindingInput, ChannelKeyProblem>();
  for (const binding of bindings) {
    if (binding.kind !== 'value') {
      continue;
    }
    if (!isChannelKey(binding.key)) {
      problems.set(binding, 'invalid');
    } else if ((counts.get(binding.key) ?? 0) > 1) {
      problems.set(binding, 'duplicate');
    }
  }
  return problems;
}

function sameReading(a: TwinValueReading, b: TwinValueReading): boolean {
  return a.value === b.value && a.at === b.at;
}

/**
 * 앞 응답에 새 응답을 합친다. `full` 이면 새 것이 전부다(사라진 키는 빠진다). 아니면 변경분을 얹는다. 값과 `at` 이
 * 같은 채널은 앞의 객체를 그대로 둔다 — 같은 값으로 새 객체를 만들면 그 채널을 읽는 화면이 다시 그려진다. 바뀐 것이
 * 없으면 `values` 도 앞의 객체다.
 */
export function mergeSnapshot(
  prev: TwinValuesSnapshot | undefined,
  next: TwinValuesSnapshot
): TwinValuesSnapshot {
  if (!prev) {
    return next;
  }
  const base = next.full ? {} : prev.values;
  let changed =
    next.full && Object.keys(prev.values).length !== Object.keys(next.values).length;
  const values: Record<string, TwinValueReading> = {...base};
  for (const [key, reading] of Object.entries(next.values)) {
    const old = prev.values[key];
    if (old && sameReading(old, reading)) {
      values[key] = old;
    } else {
      values[key] = reading;
      changed = true;
    }
  }
  return {...next, values: changed ? values : prev.values};
}

/**
 * 끊긴 채널의 값 키(`nodeId::slot`). 끊김 기준(`staleAfterSec`)이 있는 값 바인딩만 본다. 마지막으로 받은 시각이
 * 기준보다 오래됐거나, 한 번도 받지 못했으면(`at` 이 null) 끊겼다(D15). 시각은 서버 시각(`serverNowMs`)으로 잰다 —
 * 이 컴퓨터의 시계가 틀려도 판정이 같다.
 */
export function staleKeysAt(
  bindings: readonly TwinBinding[],
  channels: Readonly<Record<string, TwinValueReading>>,
  serverNowMs: number
): Set<string> {
  const stale = new Set<string>();
  for (const binding of bindings) {
    if (binding.kind !== 'value') {
      continue;
    }
    const limit = binding.target.staleAfterSec;
    if (limit === undefined) {
      continue;
    }
    const at = channels[binding.key]?.at ?? null;
    if (at === null || serverNowMs - Date.parse(at) > limit * 1000) {
      stale.add(valueKey(binding.nodeId, binding.slot));
    }
  }
  return stale;
}
