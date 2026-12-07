/**
 * 값 → 움직임의 사상.
 *
 * 뷰어가 프레임마다 부르는 계층이라 three 도 React 도 모른다. 순수 함수라
 * 프레임 예산 밖에서 단위 테스트되고, 라이브·리플레이·시뮬레이션 어디서 값이 와도
 * 같은 결과를 낸다.
 *
 * 움직임을 세 갈래로 나눈 이유는 비용이 다르기 때문이다.
 *
 * 1. **파라미터 구동**(joint·lift) — 값이 빌더 파라미터를 바꾼다. 지오메트리를
 *    다시 만들어야 해서 비싸지만, 관절각은 초당 몇 번 수준이라 감당된다.
 *    프레임마다 다시 만들지 않도록 값을 양자화한다.
 * 2. **흐름 표시**(beltScroll) — 지오메트리를 건드리지 않고 표시자만 흘려보낸다.
 *    벨트 표면 UV 를 굴리려면 UV 가 있어야 하는데 파라메트릭 메시에는 없고,
 *    무엇보다 "몇 m/s 로 도는가"는 표시자 간격으로 읽는 편이 정확하다.
 * 3. **위치 구동**(travel) — 노드를 제 로컬 +X 를 따라 옮긴다. 지오메트리도
 *    표시자도 건드리지 않아 가장 싸다.
 */
import type {TwinNode} from '@/lib/twin/document';
import {getParametricBuilder} from '@/lib/twin/parametric';
import type {AnimChannelKind, ParamValues} from '@/lib/twin/parametric/types';

/** 채널 하나의 현재 읽기 — 애니메이션에 필요한 최소. */
export interface AnimInput {
  slot: string;
  value: number | boolean | string | null;
  /** 게이지 규칙. travel/lift 의 물리 범위를 여기서 읽는다. */
  min?: number;
  max?: number;
}

/**
 * 관절각을 0.5° 단위로 접는다. 생성 신호는 박자(250 ms)마다 잡음이 섞인 값을 내는데,
 * 그때마다 팔 지오메트리를 다시 만들면 프레임이 그 비용에 묶인다. 눈으로는
 * 구별되지 않는 폭이다.
 */
const JOINT_QUANTUM = 0.5;

/** 행정(0..1)은 1% 단위. 프레스 램의 100단계면 육안으로 연속이다. */
const STROKE_QUANTUM = 0.01;

function quantize(value: number, step: number): number {
  // 부동소수 찌꺼기(−30.200000000000003)를 떼어 낸다 — 값이 지오메트리 서명에
  // 그대로 들어가므로 같은 각이 다른 문자열이 되면 캐시가 어긋난다.
  return Math.round(Math.round(value / step) * step * 1e6) / 1e6;
}

function numeric(input: AnimInput | undefined): number | null {
  if (!input) {
    return null;
  }
  if (typeof input.value === 'number' && Number.isFinite(input.value)) {
    return input.value;
  }
  if (typeof input.value === 'boolean') {
    return input.value ? 1 : 0;
  }
  return null;
}

/** 노드의 빌더가 선언한 채널. 없으면 정적 설비다. */
export function animChannels(
  node: TwinNode
): readonly {name: string; kind: AnimChannelKind}[] {
  if (node.source.kind !== 'parametric') {
    return [];
  }
  return getParametricBuilder(node.source.builderId)?.anim ?? [];
}

/**
 * 값이 덮어써야 하는 빌더 파라미터.
 *
 * 채널 이름과 파라미터 이름이 같을 때만 덮는다. 매핑표를 따로 두지 않은 이유는,
 * 빌더가 `anim: [{name: 'j1'}]` 라고 선언하면서 파라미터도 `j1` 로 두는 것이
 * 이미 규약이기 때문이다 — 표를 하나 더 두면 둘이 어긋날 자리가 생긴다.
 */
export function paramOverrides(
  node: TwinNode,
  inputs: readonly AnimInput[]
): ParamValues | null {
  if (node.source.kind !== 'parametric') {
    return null;
  }
  const builder = getParametricBuilder(node.source.builderId);
  if (!builder) {
    return null;
  }

  const bySlot = new Map(inputs.map(input => [input.slot, input]));
  const overrides: ParamValues = {};
  let touched = false;

  for (const channel of builder.anim ?? []) {
    if (channel.kind !== 'joint' && channel.kind !== 'lift') {
      continue;
    }
    const def = builder.params[channel.name];
    if (!def || (def.kind !== 'number' && def.kind !== 'integer')) {
      continue;
    }
    const raw = numeric(bySlot.get(channel.name));
    if (raw === null) {
      continue;
    }
    const step =
      channel.quantum && channel.quantum > 0
        ? channel.quantum
        : channel.kind === 'joint'
          ? JOINT_QUANTUM
          : STROKE_QUANTUM;
    overrides[channel.name] = quantize(Math.min(def.max, Math.max(def.min, raw)), step);
    touched = true;
  }

  return touched ? overrides : null;
}

/**
 * 벨트 표시자의 속도(m/s). 0 이면 멈춘 것이고, 음수면 역방향이다.
 *
 * 게이지 범위가 있으면 값을 그 범위에 맞춰 정규화한 뒤 최대 2 m/s 로 사상한다 —
 * 레지스터가 0..27648(아날로그 원시값)처럼 큰 수를 보내는 것이 흔한데, 그대로
 * m/s 로 읽으면 표시자가 한 프레임에 씬을 가로지른다.
 */
export function flowSpeed(inputs: readonly AnimInput[], node: TwinNode): number {
  const channels = animChannels(node);
  const belt = channels.find(channel => channel.kind === 'beltScroll');
  if (!belt) {
    return 0;
  }
  const input = inputs.find(item => item.slot === belt.name);
  const raw = numeric(input);
  if (raw === null) {
    return 0;
  }
  if (input?.min !== undefined && input?.max !== undefined && input.max > input.min) {
    const normalized = (raw - input.min) / (input.max - input.min);
    return Math.max(-1, Math.min(1, normalized)) * 2;
  }
  // 범위가 없으면 값을 그대로 m/s 로 본다. 현장 태그가 이미 실공학 단위인
  // 경우가 있고, 그때 범위를 강제하면 정확한 값을 일부러 뭉개는 셈이 된다.
  return Math.max(-5, Math.min(5, raw));
}

/**
 * 노드가 제자리에서 밀려나야 하는 거리(m, 로컬 +X 기준).
 *
 * `travel` 채널의 0..1 진행도를 게이지 범위(미터)로 편다. 범위가 없으면 움직이지
 * 않는다 — 임의의 기본 거리를 정하면 AGV 가 저작자가 의도한 적 없는 곳까지 간다.
 */
export function travelOffset(inputs: readonly AnimInput[], node: TwinNode): number {
  const travel = animChannels(node).find(channel => channel.kind === 'travel');
  if (!travel) {
    return 0;
  }
  const input = inputs.find(item => item.slot === travel.name);
  const raw = numeric(input);
  if (raw === null || input?.min === undefined || input?.max === undefined) {
    return 0;
  }
  const progress = Math.max(0, Math.min(1, raw));
  return input.min + progress * (input.max - input.min);
}

/**
 * 표시자의 다음 위상. 0..1 을 순환하며, 길이로 나누어 속도가 실제 m/s 가 되게 한다.
 *
 * delta 를 인자로 받는 이유: 프레임 간격을 가정하면 느린 기기에서 벨트가 느려진다.
 * 화면이 하는 말이 "설비가 느리다"인지 "브라우저가 느리다"인지 구별되지 않으면
 * 트윈은 계측 도구가 아니게 된다.
 */
export function advancePhase(
  phase: number,
  speedMetersPerSecond: number,
  spacingMeters: number,
  deltaSeconds: number
): number {
  if (spacingMeters <= 0) {
    return phase;
  }
  // 탭이 오래 숨어 있다 돌아오면 delta 가 몇 초씩 된다. 그대로 곱하면 표시자가
  // 순간이동한 것처럼 보인다. 상한을 0.25 s(4 fps)로 둔 이유: 이보다 촘촘한
  // 값으로 자르면 느린 기기에서 벨트가 실제보다 느리게 도는데, 그러면 화면이
  // "설비가 느리다"고 거짓말을 한다.
  const step = Math.min(deltaSeconds, 0.25);
  const next = phase + (speedMetersPerSecond * step) / spacingMeters;
  return next - Math.floor(next);
}

/**
 * 이 노드에 `travel` 채널을 물린 읽기가 있는가.
 *
 * "값이 0 이다" 와 "바인딩이 없다" 를 갈라야 한다 — 멈춰 선 AGV(값 0)와 아직 아무것도
 * 물리지 않은 AGV 는 화면에서 다르게 굴어야 하기 때문이다. 앞은 서 있어야 하고,
 * 뒤는 순찰(`patrol`)이 돌 수 있다.
 */
export function hasTravelInput(inputs: readonly AnimInput[], node: TwinNode): boolean {
  const travel = animChannels(node).find(channel => channel.kind === 'travel');
  return travel ? inputs.some(item => item.slot === travel.name) : false;
}

/**
 * 순찰 거리(m). 순찰이 꺼져 있거나 `travel` 채널이 없으면 `null`.
 *
 * 거리를 파라미터로 받는 이유는 `travelOffset` 이 게이지 범위를 요구하는 것과 같다 —
 * 임의의 기본 거리를 정하면 AGV 가 저작자가 의도한 적 없는 곳까지 간다. 다만 순찰에는
 * 게이지가 없으므로 빌더가 직접 묻는다.
 */
export function patrolDistance(node: TwinNode): number | null {
  if (!animChannels(node).some(channel => channel.kind === 'travel')) {
    return null;
  }
  if (node.source.kind !== 'parametric' || node.source.params.patrol !== true) {
    return null;
  }
  const distance = node.source.params.patrolDistance;
  return typeof distance === 'number' && Number.isFinite(distance) && distance > 0
    ? distance
    : null;
}

/** 순찰 속도(m/s). 사람 걸음 · 구내 AGV 가 대체로 이 근처다. */
export const PATROL_SPEED = 1;

/**
 * 경과 시간(초) → 순찰 위치(m). 0 → distance → 0 을 오가는 삼각파다.
 *
 * 왕복인 이유는 방향이 하나뿐이기 때문이다(`travel` 은 로컬 +X 로만 민다). 한 방향으로
 * 계속 흐르면 AGV 가 순간이동으로 되돌아오고, 그건 순찰이 아니라 고장으로 읽힌다.
 */
export function patrolOffset(distance: number, elapsedSeconds: number): number {
  if (distance <= 0) {
    return 0;
  }
  const halfPeriod = distance / PATROL_SPEED;
  const period = halfPeriod * 2;
  const t = ((elapsedSeconds % period) + period) % period;
  return t <= halfPeriod
    ? (t / halfPeriod) * distance
    : (1 - (t - halfPeriod) / halfPeriod) * distance;
}
