/**
 * 트윈 데이터 제공자 계약.
 *
 * 이 인터페이스가 이 기능의 척추다. 라이브(수동 값 · 생성 신호)·리플레이(기록)·시뮬레이션(가상)이
 * 전부 같은 모양을 내놓기 때문에, 뷰어와 애니메이션 드라이버는 값이 어디서 왔는지
 * 알 필요가 없다. 모드마다 뷰어를 따로 두면 세 벌의 렌더링이 서로 조금씩 어긋나고,
 * "리플레이에서만 안 보이는 설비" 같은 버그가 생긴다.
 */

/** `nodeId::slot` → 원본 값. 해석(상태·게이지)은 뷰어가 규칙과 함께 한다. */
export type TwinValueMap = Record<string, number | boolean | string | null>;

/** 값 하나를 가리키는 키. 문자열 하나로 합쳐 두면 맵 조회가 한 번으로 끝난다. */
export function valueKey(nodeId: string, slot: string): string {
  return `${nodeId}::${slot}`;
}

/** 제공자가 어떤 모드인지. 화면 상단 배지가 이 값을 그대로 보여 준다. */
export type TwinProviderMode = 'live' | 'recorded' | 'simulated';

/** 연결 상태. 값이 안 오는 것과 연결이 끊긴 것을 화면이 구별해야 한다. */
export type TwinProviderStatus = 'idle' | 'connecting' | 'ready' | 'degraded' | 'error';

export interface TwinDataSnapshot {
  mode: TwinProviderMode;
  status: TwinProviderStatus;
  values: TwinValueMap;
  /** 마지막으로 값이 갱신된 시각(ms). 화면이 "몇 초 전"을 보여 준다. */
  updatedAt: number | null;
  /** 값을 못 만든 이유(i18n `viewer.issues.*` 키). 기록을 읽지 못한 것 등. */
  issues: readonly string[];
}
