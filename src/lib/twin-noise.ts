/**
 * 각본(What-if 시뮬레이션, 화면의 `lib/twin/simulation.ts`)의 `noise` 사건이 쓰는 결정적 잡음. 순수 함수라 같은
 * (시드, 키, 시각)이면 언제나 같은 값이다 — 스크럽이 시간을 앞뒤로 건너뛰어도 같은 시각은 같은 값이어야 한다.
 * app.cvp.run 의 같은 식을 옮겼다. 예전에는 생성 신호(`signal` 바인딩)도 이것을 썼다(트윈 값 REST API 로드맵 D3).
 */

/**
 * 시드 하나에서 0..1 난수를 뽑는다(mulberry32). 상태를 들고 다니지 않고 (시드, 좌표)로 매번 새로 계산한다 —
 * 스크럽이 시간을 앞뒤로 건너뛰어도 같은 시각은 같은 값이어야 한다. app.cvp.run 의 같은 함수를 옮겼다.
 */
export function hashedRandom(seed: number, a: number, b: number): number {
  let x = (seed | 0) ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1);
  x = Math.imul(x ^ (x >>> 15), 1 | x);
  x ^= x + Math.imul(x ^ (x >>> 7), 61 | x);
  return ((x ^ (x >>> 14)) >>> 0) / 4294967296;
}

/** 문자열 키를 정수로(FNV-1a). 같은 키는 언제나 같은 수다. */
export function keyHash(key: string): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash | 0;
}

/**
 * 주기 칸으로 나눈 잡음. 칸 경계의 난수 둘 사이를 선형 보간한다 — 칸마다 난수를 새로 뽑으면 값이 톱니처럼 튀어
 * 계측값이 아니라 고장 난 센서처럼 보인다. `elapsedMs` 는 잡음이 시작된 뒤 지난 시간이다.
 */
export function noiseAt(
  seed: number,
  key: string,
  elapsedMs: number,
  periodMs: number,
  center: number,
  amplitude: number
): number {
  const step = Math.floor(elapsedMs / periodMs);
  const phase = (elapsedMs % periodMs) / periodMs;
  const hash = keyHash(key);
  const a = hashedRandom(seed, hash, step) * 2 - 1;
  const b = hashedRandom(seed, hash, step + 1) * 2 - 1;
  return center + (a + (b - a) * phase) * amplitude;
}
