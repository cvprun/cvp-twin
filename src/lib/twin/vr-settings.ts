/**
 * 현장 몰입의 이동 방식 설정 — 기기(`localStorage`)에 남는 값.
 *
 * 이동 방식은 사람의 멀미 취향이지 씬의 속성이 아니라 씬 문서·서버에 쓰지 않는다.
 * 따라가기(레일)는 진입할 때 고르는 것이라 여기 없다.
 */

export interface TwinVrSettings {
  /** 왼 스틱 스무스 이동. 기본은 텔레포트뿐. */
  smooth: boolean;
  /** 스냅 턴 각도(도), 15 단위. */
  snapDeg: number;
  /** 스무스 이동·WASD 속도(m/s). */
  speed: number;
  /**
   * 그림자를 드리우는가. 하늘돔의 `shadows` 파라미터와 **둘 다** 켜져야 진다 —
   * 헤드셋에서 프레임이 모자랄 때 씬을 고치지 않고 끌 수 있는 마지막 레버다.
   */
  shadows: boolean;
  /**
   * VR 시점 높이 보정(m). 헤드셋이 알려 준 눈높이에 이만큼 더한다.
   *
   * 자동 맞춤(`local-floor` 실측이 캐릭터 눈높이보다 낮으면 그만큼 올린다)만으로는
   * 모자란 자리가 남는다 — 앉아서 노는 사람, 바닥 기준이 어긋난 헤드셋, 단순히 더 높이
   * 보고 싶은 사람. 손목 패널에서 한 칸씩 올리고 내린다.
   */
  eyeLift: number;
}

/** 헤드셋 이동 방식의 기본값. `vrSettings` 를 controlled 로 쓸 때 처음 값으로 둔다. */
export const TWIN_VR_DEFAULTS: TwinVrSettings = {
  smooth: false,
  snapDeg: 30,
  speed: 1.4,
  shadows: true,
  eyeLift: 0,
};

const STORAGE_KEY = 'cvp.twin.vr';
const SNAP_STEP = 15;
const SNAP_MIN = 15;
const SNAP_MAX = 90;
const SPEED_MIN = 0.5;
const SPEED_MAX = 3;
/** 시점 높이 보정 한 칸(m)과 범위. 위로 넉넉한 이유는 앉아서 노는 사람 때문이다. */
export const EYE_LIFT_STEP = 0.05;
export const EYE_LIFT_MIN = -0.5;
export const EYE_LIFT_MAX = 1;

/** 한 칸 단위로 맞추고 범위를 자른다. 손목 패널의 ± 도 이 함수를 거친다. */
export function clampEyeLift(value: number): number {
  const snapped = Math.round(value / EYE_LIFT_STEP) * EYE_LIFT_STEP;
  return Math.max(EYE_LIFT_MIN, Math.min(EYE_LIFT_MAX, Number(snapped.toFixed(2))));
}

/** 모르는 키·틀린 타입은 버리고 범위는 자른다. 항상 완전한 설정을 돌려준다. */
export function clampTwinVrSettings(value: unknown): TwinVrSettings {
  const next = {...TWIN_VR_DEFAULTS};
  if (typeof value !== 'object' || value === null) {
    return next;
  }
  const raw = value as Record<string, unknown>;
  if (typeof raw.smooth === 'boolean') {
    next.smooth = raw.smooth;
  }
  if (typeof raw.snapDeg === 'number' && Number.isFinite(raw.snapDeg)) {
    const snapped = Math.round(raw.snapDeg / SNAP_STEP) * SNAP_STEP;
    next.snapDeg = Math.max(SNAP_MIN, Math.min(SNAP_MAX, snapped));
  }
  if (typeof raw.speed === 'number' && Number.isFinite(raw.speed)) {
    next.speed = Math.max(SPEED_MIN, Math.min(SPEED_MAX, raw.speed));
  }
  if (typeof raw.shadows === 'boolean') {
    next.shadows = raw.shadows;
  }
  if (typeof raw.eyeLift === 'number' && Number.isFinite(raw.eyeLift)) {
    next.eyeLift = clampEyeLift(raw.eyeLift);
  }
  return next;
}

/** 기기에 남긴 설정. 저장소가 없거나 손상되어 있으면 기본값. */
export function loadTwinVrSettings(): TwinVrSettings {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return clampTwinVrSettings(raw ? JSON.parse(raw) : null);
  } catch {
    return {...TWIN_VR_DEFAULTS};
  }
}

/** 기본값과 다른 키만 남긴다 — 기본값이 바뀌어도 옛 저장이 붙들지 않게. */
export function saveTwinVrSettings(settings: TwinVrSettings): void {
  const diff: Partial<TwinVrSettings> = {};
  (Object.keys(TWIN_VR_DEFAULTS) as (keyof TwinVrSettings)[]).forEach(key => {
    if (settings[key] !== TWIN_VR_DEFAULTS[key]) {
      Object.assign(diff, {[key]: settings[key]});
    }
  });
  try {
    if (Object.keys(diff).length === 0) {
      localStorage.removeItem(STORAGE_KEY);
    } else {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(diff));
    }
  } catch {
    // 사생활 보호 모드 등 — 설정은 세션 동안만 산다.
  }
}
