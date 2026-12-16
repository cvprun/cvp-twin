/**
 * 올리기 전 검사가 쓰는 한도. 한도는 파일을 받는 쪽(host 의 저장소)이 정한다. host 가 포트의 `limits` 로 주면 검사와
 * 거절 문구가 그 값을 쓰고, 주지 않으면 아래 기본값을 쓴다(docs/guides/host-port.md 의 "올리기 한도"). React ·
 * three · DOM 을 쓰지 않는다.
 */

export interface TwinLimits {
  /** 모델(GLB) 한 장의 바이트 상한. */
  modelMaxBytes: number;
  /** 화면 그림 한 장의 바이트 상한. */
  screenImageMaxBytes: number;
  /** 화면 그림의 가로 · 세로 상한(px). */
  screenImageMaxSide: number;
}

const KIB = 1024;
const MIB = 1024 * 1024;

/** host 가 한도를 주지 않았을 때의 값. */
export const TWIN_DEFAULT_LIMITS: Readonly<TwinLimits> = Object.freeze({
  modelMaxBytes: 200 * MIB,
  screenImageMaxBytes: 10 * MIB,
  screenImageMaxSide: 16384,
});

/** 한도로 쓸 수 있는 값인가(유한한 양수). */
function usable(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value > 0;
}

/** 빠진 항목과 쓸 수 없는 값(유한한 양수가 아닌 것)을 기본값으로 채운다. */
export function resolveTwinLimits(limits: Partial<TwinLimits> = {}): TwinLimits {
  return {
    modelMaxBytes: usable(limits.modelMaxBytes)
      ? limits.modelMaxBytes
      : TWIN_DEFAULT_LIMITS.modelMaxBytes,
    screenImageMaxBytes: usable(limits.screenImageMaxBytes)
      ? limits.screenImageMaxBytes
      : TWIN_DEFAULT_LIMITS.screenImageMaxBytes,
    screenImageMaxSide: usable(limits.screenImageMaxSide)
      ? limits.screenImageMaxSide
      : TWIN_DEFAULT_LIMITS.screenImageMaxSide,
  };
}

/** 바이트 상한을 문구에 넣을 글자로 바꾼다. 1 MiB 이상은 MiB, 그 아래는 KiB 이고 소수는 한 자리까지다. */
export function byteLimitText(bytes: number): string {
  const [amount, unit] = bytes >= MIB ? [bytes / MIB, 'MiB'] : [bytes / KIB, 'KiB'];
  return `${Math.round(amount * 10) / 10} ${unit}`;
}
