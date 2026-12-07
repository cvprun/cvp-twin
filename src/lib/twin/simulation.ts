/**
 * What-if 시뮬레이션 엔진.
 *
 * 각본(초기값 + 시각별 이벤트)을 받아 "t 밀리초 시점의 값 맵"을 만든다. 순수
 * 함수라 같은 각본을 같은 시각으로 물으면 언제나 같은 답이 나온다 — 그것이
 * 검토 도구의 최소 조건이다. 실행할 때마다 결과가 달라지면 두 배치안을 비교할 수
 * 없고, 남에게 "이 시나리오에서 이렇게 된다"고 보여 줄 수도 없다.
 *
 * 그래서 난수도 시드에서 나온다. `Math.random()` 을 쓰면 같은 각본이 매번 다른
 * 이야기를 하고, 그 차이가 배치 때문인지 운 때문인지 구별되지 않는다.
 */
import type {TwinValueMap} from '@/lib/twin/provider';
import {noiseAt} from '@/lib/twin-noise';

/** 값 하나를 시각 t 에 어떻게 바꾸는가. */
export type TwinScenarioEvent =
  /** 그 시각에 값을 못 박는다. 스위치·설정값·고장 주입이 전부 이 모양이다. */
  | {kind: 'set'; t: number; key: string; value: number | boolean | string}
  /** `t` 부터 `durationMs` 동안 `from`→`to` 로 선형 변화. 승온·가속이 이 모양이다. */
  | {
      kind: 'ramp';
      t: number;
      key: string;
      from: number;
      to: number;
      durationMs: number;
    }
  /**
   * `t` 부터 값이 `center` 주변을 헤맨다. 실제 계측값은 정지 상태에서도 떨리고,
   * 그 떨림이 없으면 임계값 규칙이 실제보다 훨씬 얌전하게 보인다.
   */
  | {
      kind: 'noise';
      t: number;
      key: string;
      center: number;
      amplitude: number;
      periodMs: number;
    };

export interface TwinScenarioSpec {
  version: 1;
  /** 각본 길이(ms). 타임라인의 끝이다. */
  durationMs: number;
  /** 난수 시드. 같은 시드면 같은 이야기다. */
  seed: number;
  /** t=0 의 값. 여기 없는 키는 이벤트가 건드리기 전까지 값이 없다. */
  initial: TwinValueMap;
  events: TwinScenarioEvent[];
}

export const EMPTY_SCENARIO: TwinScenarioSpec = {
  version: 1,
  durationMs: 60_000,
  seed: 1,
  initial: {},
  events: [],
};

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback;
}

function parseEvent(raw: unknown): TwinScenarioEvent | null {
  if (!isRecord(raw) || typeof raw.key !== 'string' || !raw.key) {
    return null;
  }
  const t = finiteNumber(raw.t, -1);
  if (t < 0) {
    return null;
  }

  if (raw.kind === 'set') {
    const value = raw.value;
    if (
      typeof value === 'number' ||
      typeof value === 'boolean' ||
      typeof value === 'string'
    ) {
      return {kind: 'set', t, key: raw.key, value};
    }
    return null;
  }

  if (raw.kind === 'ramp') {
    const durationMs = finiteNumber(raw.durationMs, 0);
    // 길이 0 짜리 램프는 set 과 같은데, 나눗셈에서 0 이 되어 무한대를 만든다.
    if (durationMs <= 0) {
      return null;
    }
    return {
      kind: 'ramp',
      t,
      key: raw.key,
      from: finiteNumber(raw.from, 0),
      to: finiteNumber(raw.to, 0),
      durationMs,
    };
  }

  if (raw.kind === 'noise') {
    const periodMs = finiteNumber(raw.periodMs, 0);
    if (periodMs <= 0) {
      return null;
    }
    return {
      kind: 'noise',
      t,
      key: raw.key,
      center: finiteNumber(raw.center, 0),
      amplitude: Math.abs(finiteNumber(raw.amplitude, 0)),
      periodMs,
    };
  }

  return null;
}

/** 각본 JSONB 를 방어적으로 좁힌다. 손으로 편집되고 옛 버전에서 넘어온다. */
export function parseScenario(raw: unknown): TwinScenarioSpec {
  if (!isRecord(raw)) {
    return EMPTY_SCENARIO;
  }
  const initial: TwinValueMap = {};
  if (isRecord(raw.initial)) {
    for (const [key, value] of Object.entries(raw.initial)) {
      if (
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        typeof value === 'string' ||
        value === null
      ) {
        initial[key] = value;
      }
    }
  }
  const events = Array.isArray(raw.events)
    ? raw.events.map(parseEvent).filter((event): event is TwinScenarioEvent => !!event)
    : [];
  // 이벤트 순서를 시각으로 고정한다. 편집기가 순서를 흐트러뜨려도 결과가 같아야
  // "같은 각본은 같은 결과"가 성립한다.
  events.sort((a, b) => a.t - b.t);

  return {
    version: 1,
    durationMs: Math.max(0, finiteNumber(raw.durationMs, EMPTY_SCENARIO.durationMs)),
    seed: finiteNumber(raw.seed, EMPTY_SCENARIO.seed),
    initial,
    events,
  };
}

/**
 * 각본의 `timeMs` 시점 값.
 *
 * 처음부터 접어 온다 — 이벤트가 수백 개 수준이라 매번 접어도 프레임 예산 안이고,
 * 그 대신 어느 시각을 물어도 같은 답이 나온다(스크럽이 앞뒤로 뛰어도).
 */
export function scenarioValuesAt(spec: TwinScenarioSpec, timeMs: number): TwinValueMap {
  const values: TwinValueMap = {...spec.initial};

  for (const event of spec.events) {
    if (event.t > timeMs) {
      break; // 시각순 정렬이라 뒤는 볼 필요가 없다.
    }
    switch (event.kind) {
      case 'set':
        values[event.key] = event.value;
        break;
      case 'ramp': {
        const progress = Math.min(1, (timeMs - event.t) / event.durationMs);
        values[event.key] = event.from + (event.to - event.from) * progress;
        break;
      }
      case 'noise':
        // 생성 신호(`signal` 바인딩)의 잡음과 같은 식이다 — 라이브와 각본의 떨림이 같은 모양이어야 둘을 오가며
        // 볼 때 다른 설비처럼 보이지 않는다.
        values[event.key] = noiseAt(
          spec.seed,
          event.key,
          timeMs - event.t,
          event.periodMs,
          event.center,
          event.amplitude
        );
        break;
    }
  }

  return values;
}

/** 각본이 건드리는 값 키. 편집기가 무엇을 이미 다루는지 보여 준다. */
export function scenarioKeys(spec: TwinScenarioSpec): string[] {
  const keys = new Set(Object.keys(spec.initial));
  for (const event of spec.events) {
    keys.add(event.key);
  }
  return [...keys].sort();
}
