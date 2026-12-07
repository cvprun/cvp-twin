/**
 * 기록 세그먼트의 형식과 되감기.
 *
 * 세그먼트는 JSONL 이다 — 한 줄이 한 시점이고, 줄 단위라 스트리밍으로 이어 붙일
 * 수 있으며 중간이 손상되어도 그 줄만 버리면 된다. 배열 JSON 하나였다면 파일이 온전히
 * 닫혀야 파싱되는데, 기록은 브라우저가 닫히거나 탭이 비정상 종료되는 순간 끊긴다.
 *
 * 값은 `nodeId::slot` 키의 **바뀐 것만** 싣는다. 태그 50개짜리 씬을 초당 한 번
 * 통째로 적으면 대부분이 직전과 같은 값의 반복이 되고, 한 시간이 수십 MB 가 된다.
 */
import type {TwinValueMap} from '@/lib/twin/provider';

/** 세그먼트의 한 줄. `t` 는 기록 시작 기준 밀리초. */
export interface TwinSample {
  t: number;
  /** 직전 시점과 달라진 값만. 처음 줄은 전체다. */
  v: TwinValueMap;
}

/** 값 하나가 언제 어떻게 바뀌었는지를 시간순으로 편 것. 되감기의 색인이다. */
export interface TwinTimeline {
  samples: TwinSample[];
  /** 기록 길이(ms). 마지막 시점이다. */
  durationMs: number;
}

const MAX_LINE_BYTES = 65536;

/** 직전 값과 달라진 것만 남긴다. 같으면 빈 객체 — 호출자가 버릴지 정한다. */
export function diffValues(previous: TwinValueMap, next: TwinValueMap): TwinValueMap {
  const out: TwinValueMap = {};
  for (const [key, value] of Object.entries(next)) {
    if (previous[key] !== value) {
      out[key] = value;
    }
  }
  return out;
}

/** 시점들을 JSONL 로 굳힌다. 줄 끝의 개행이 있어야 이어 붙일 수 있다. */
export function encodeSegment(samples: readonly TwinSample[]): string {
  return (
    samples.map(sample => JSON.stringify(sample)).join('\n') +
    (samples.length ? '\n' : '')
  );
}

/**
 * JSONL 을 시점 배열로 되돌린다.
 *
 * 손상된 줄은 버리고 계속한다 — 기록은 프로세스가 종료되는 순간 잘리므로 마지막 줄이
 * 반쯤 쓰인 채 남는 것이 정상이고, 그 한 줄 때문에 한 시간을 못 여는 것이 손해다.
 */
export function decodeSegment(text: string): TwinSample[] {
  const out: TwinSample[] = [];
  for (const line of text.split('\n')) {
    if (!line || line.length > MAX_LINE_BYTES) {
      continue;
    }
    try {
      const parsed = JSON.parse(line) as Partial<TwinSample>;
      if (
        typeof parsed.t === 'number' &&
        Number.isFinite(parsed.t) &&
        typeof parsed.v === 'object' &&
        parsed.v !== null
      ) {
        out.push({t: parsed.t, v: parsed.v as TwinValueMap});
      }
    } catch {
      // 반쯤 쓰인 줄. 다음 줄로 넘어간다.
    }
  }
  return out;
}

/** 세그먼트 여럿을 하나의 타임라인으로 잇는다. 시간 순서를 강제한다. */
export function buildTimeline(segments: readonly TwinSample[][]): TwinTimeline {
  const samples = segments.flat().sort((a, b) => a.t - b.t);
  return {samples, durationMs: samples.length ? samples[samples.length - 1].t : 0};
}

/**
 * 타임라인의 특정 시점 값.
 *
 * 델타만 저장하므로 처음부터 접어 와야 한다. 스크럽은 대개 앞으로 조금씩
 * 움직이므로, 직전 결과와 그 인덱스를 받아 이어서 접는다 — 매번 처음부터
 * 접으면 긴 기록에서 슬라이더 반응이 둔해진다.
 */
export function sampleAt(
  timeline: TwinTimeline,
  timeMs: number,
  resume?: {index: number; values: TwinValueMap}
): {index: number; values: TwinValueMap} {
  const start =
    resume && resume.index >= 0 && timeline.samples[resume.index]?.t <= timeMs
      ? resume
      : {index: -1, values: {} as TwinValueMap};

  let index = start.index;
  let values = start.values;
  let changed = false;

  while (
    index + 1 < timeline.samples.length &&
    timeline.samples[index + 1].t <= timeMs
  ) {
    index += 1;
    if (!changed) {
      values = {...values};
      changed = true;
    }
    Object.assign(values, timeline.samples[index].v);
  }

  return {index, values};
}

/** 세그먼트의 R2 키. 인덱스가 곧 순서라 목록 조회 없이 이어 받을 수 있다. */
export function segmentKey(prefix: string, index: number): string {
  return `${prefix}/${String(index).padStart(6, '0')}.jsonl`;
}

/** 기록에 담긴 값 키들. 되감기 화면이 무엇을 보여 줄 수 있는지 알려 준다. */
export function timelineKeys(timeline: TwinTimeline): string[] {
  const keys = new Set<string>();
  for (const sample of timeline.samples) {
    for (const key of Object.keys(sample.v)) {
      keys.add(key);
    }
  }
  return [...keys].sort();
}
