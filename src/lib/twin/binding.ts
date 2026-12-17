/**
 * 바인딩 값 → 화면의 사상.
 *
 * 이 계층이 "값이 80이다"를 "이 설비는 경고 상태이고, 게이지는 80%이며, 라벨은
 * 80 °C 다"로 바꾼다. 뷰어·애니메이터가 공유하는 유일한 해석기라, 라이브·리플레이·
 * 시뮬레이션 어느 쪽에서 값이 와도 화면이 같은 규칙으로 반응한다.
 *
 * 규칙을 노드가 아니라 바인딩에 두는 이유: 같은 설비라도 온도와 속도는 다른
 * 임계값을 갖는다. 노드 단위 규칙은 그 둘을 한 벌로 묶어 버린다.
 */
import {twinScreenImageTargetSchema, twinValueTargetSchema} from '@/schemas/twin';
import type {
  TwinBindingKind,
  TwinBindingRules,
  TwinBindingTarget,
  TwinScreenImageTarget,
  TwinValueInputKind,
  TwinValueTarget,
} from '@/types/twin';

/** 화면이 아는 상태. 색·알람·정렬 순서가 전부 이 세 값에서 갈린다. */
export type TwinStatus = 'ok' | 'warn' | 'alarm' | 'unknown';

/** 상태별 색. 뷰어가 노드를 물들일 때 쓴다. */
export const STATUS_COLORS: Record<TwinStatus, string> = {
  ok: '#22c55e',
  warn: '#f59e0b',
  alarm: '#ef4444',
  unknown: '#64748b',
};

/**
 * 임계값 규칙. 값이 숫자일 때만 쓰인다.
 *
 * 상한과 하한을 따로 두는 이유: 현장 값의 절반은 "너무 높으면 위험"(온도·압력)이고
 * 나머지 절반은 "너무 낮으면 위험"(유량·재고)이다. 한쪽만 두면 나머지 절반을
 * 부호를 뒤집어 적어야 하는데, 그러면 화면의 숫자와 규칙의 숫자가 달라진다.
 */
export interface TwinThresholdRules {
  warnAbove?: number;
  alarmAbove?: number;
  warnBelow?: number;
  alarmBelow?: number;
}

/** 게이지 범위. 없으면 게이지를 그리지 않는다. */
export interface TwinGaugeRules {
  min?: number;
  max?: number;
}

/** 표시 규칙. `twin_bindings.rules` JSONB 의 형식이다. */
export interface TwinDisplayRules extends TwinThresholdRules, TwinGaugeRules {
  /** 라벨 뒤에 붙일 단위(°C, rpm, bar…). */
  unit?: string;
  /** 소수점 자릿수. 생략하면 값 그대로. */
  precision?: number;
  /** 불리언/이산 값의 상태 사상. 키는 값의 문자열 표현. */
  states?: Record<string, TwinStatus>;
  /** 값 자체가 알람인 경우(비트 플래그 등) — true 면 alarm 으로 본다. */
  alarmWhenTruthy?: boolean;
}

/** 해석 결과. 뷰어가 노드 하나를 그리는 데 필요한 전부다. */
export interface TwinReading {
  status: TwinStatus;
  /** 0..1 로 정규화한 게이지 값. 범위가 없으면 null. */
  gauge: number | null;
  /** 화면에 그대로 쓰는 라벨. */
  label: string;
  /** 원본 값 — 애니메이션 드라이버가 쓴다. */
  value: number | boolean | string | null;
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

/** `rules` JSONB 를 방어적으로 좁힌다. 손으로 편집되거나 옛 버전에서 넘어온다. */
export function parseDisplayRules(raw: TwinBindingRules | undefined): TwinDisplayRules {
  if (!isRecord(raw)) {
    return {};
  }
  const out: TwinDisplayRules = {};
  for (const key of [
    'warnAbove',
    'alarmAbove',
    'warnBelow',
    'alarmBelow',
    'min',
    'max',
    'precision',
  ] as const) {
    const value = raw[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      out[key] = value;
    }
  }
  if (typeof raw.unit === 'string') {
    out.unit = raw.unit;
  }
  if (typeof raw.alarmWhenTruthy === 'boolean') {
    out.alarmWhenTruthy = raw.alarmWhenTruthy;
  }
  if (isRecord(raw.states)) {
    const states: Record<string, TwinStatus> = {};
    for (const [key, value] of Object.entries(raw.states)) {
      if (value === 'ok' || value === 'warn' || value === 'alarm') {
        states[key] = value;
      }
    }
    out.states = states;
  }
  return out;
}

function statusFromNumber(value: number, rules: TwinDisplayRules): TwinStatus {
  // 알람이 경고를 이긴다. 두 구간이 겹치게 적히는 것은 흔한 실수이고, 그때
  // 안전한 쪽으로 기우는 편이 낫다.
  if (
    (rules.alarmAbove !== undefined && value >= rules.alarmAbove) ||
    (rules.alarmBelow !== undefined && value <= rules.alarmBelow)
  ) {
    return 'alarm';
  }
  if (
    (rules.warnAbove !== undefined && value >= rules.warnAbove) ||
    (rules.warnBelow !== undefined && value <= rules.warnBelow)
  ) {
    return 'warn';
  }
  const hasThreshold =
    rules.alarmAbove !== undefined ||
    rules.alarmBelow !== undefined ||
    rules.warnAbove !== undefined ||
    rules.warnBelow !== undefined;
  // 임계값이 하나도 없으면 "정상"이라고 말할 근거가 없다. 초록으로 칠해 두면
  // 규칙을 안 적은 설비가 전부 정상으로 보인다.
  return hasThreshold ? 'ok' : 'unknown';
}

function formatValue(
  value: number | boolean | string | null,
  rules: TwinDisplayRules
): string {
  if (value === null || value === undefined) {
    return '—';
  }
  if (typeof value === 'boolean') {
    return value ? 'ON' : 'OFF';
  }
  if (typeof value === 'number') {
    const text =
      rules.precision !== undefined ? value.toFixed(rules.precision) : String(value);
    return rules.unit ? `${text} ${rules.unit}` : text;
  }
  return rules.unit ? `${value} ${rules.unit}` : value;
}

/** 값 하나를 화면이 쓰는 모양으로 해석한다. */
export function evaluateBinding(
  value: number | boolean | string | null | undefined,
  rules: TwinDisplayRules
): TwinReading {
  const resolved = value ?? null;

  if (resolved === null) {
    return {status: 'unknown', gauge: null, label: '—', value: null};
  }

  let status: TwinStatus = 'unknown';
  if (rules.states) {
    status = rules.states[String(resolved)] ?? 'unknown';
  }

  if (status === 'unknown' && typeof resolved === 'boolean') {
    status = rules.alarmWhenTruthy ? (resolved ? 'alarm' : 'ok') : 'unknown';
  }

  if (status === 'unknown' && typeof resolved === 'number') {
    status = statusFromNumber(resolved, rules);
  }

  let gauge: number | null = null;
  if (
    typeof resolved === 'number' &&
    rules.min !== undefined &&
    rules.max !== undefined &&
    rules.max > rules.min
  ) {
    gauge = Math.min(1, Math.max(0, (resolved - rules.min) / (rules.max - rules.min)));
  }

  return {status, gauge, label: formatValue(resolved, rules), value: resolved};
}

/** 여러 상태를 하나로 접는다. 알람 하나가 있으면 그 설비는 알람이다. */
export function worstStatus(statuses: readonly TwinStatus[]): TwinStatus {
  if (statuses.includes('alarm')) {
    return 'alarm';
  }
  if (statuses.includes('warn')) {
    return 'warn';
  }
  if (statuses.includes('ok')) {
    return 'ok';
  }
  return 'unknown';
}

/**
 * 바인딩 종류별 target 이 완성됐는지. 편집기가 "저장 가능" 을 판정하는 근거이고, 저장할 때 쓰는 입력 스키마
 * (`schemas/twin.ts`)를 그대로 쓴다 — 저장을 눌러서야 거절당하면 어느 칸이 틀렸는지 알 수 없다.
 */
export function isTargetComplete(kind: TwinBindingKind, target: unknown): boolean {
  // 종류는 host 가 돌려준 바인딩의 글자다. 모르는 종류(물려받은 키 포함)는 완성이 아니다.
  if (!Object.hasOwn(TARGET_SCHEMAS, kind)) {
    return false;
  }
  return TARGET_SCHEMAS[kind].safeParse(target).success;
}

const TARGET_SCHEMAS = {
  value: twinValueTargetSchema,
  screen_image: twinScreenImageTargetSchema,
} as const satisfies Record<
  TwinBindingKind,
  {safeParse(value: unknown): {success: boolean}}
>;

// ── 값 채널 · 새 바인딩의 처음 target ─────────────────

/** 값 채널의 입력 형태. 없으면 처음 값의 자료형으로 정한다(편집기와 뷰어의 값 패널이 같은 규칙을 쓴다). */
export function valueInputKind(target: TwinValueTarget): TwinValueInputKind {
  if (target.input) {
    return target.input.kind;
  }
  return typeof target.initial === 'boolean'
    ? 'toggle'
    : typeof target.initial === 'number'
      ? 'number'
      : 'text';
}

/** 값 채널의 입력 형태를 고르면 처음 값도 그 자료형의 처음 값으로 바꾼다(형태와 값이 어긋나면 서버가 거절한다). */
export function defaultValueTarget(
  input: TwinValueInputKind,
  options: readonly string[] = ['A', 'B']
): TwinValueTarget {
  switch (input) {
    case 'number':
      return {initial: 0, input: {kind: 'number'}};
    case 'toggle':
      return {initial: false, input: {kind: 'toggle'}};
    case 'text':
      return {initial: '', input: {kind: 'text'}};
    case 'select':
      return {
        initial: options[0] ?? '',
        input: {kind: 'select', options: [...options]},
      };
  }
}

/**
 * 종류를 고를 때의 처음 target. 화면 이미지는 고를 이미지가 정해지기 전까지 빈 객체다 — 미완성으로 보여 저장을
 * 막는다.
 */
export function defaultTarget(kind: TwinBindingKind): TwinBindingTarget {
  switch (kind) {
    case 'value':
      return defaultValueTarget('number');
    case 'screen_image':
      return {} as TwinScreenImageTarget;
  }
}
