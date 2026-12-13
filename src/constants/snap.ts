const SNAP_TRANSLATE = 0.25;
const SNAP_ROTATE_DEG = 15;
const SNAP_SCALE = 0.1;

/**
 * 스냅 단위. 회전 15° 는 설비가 라인에 직각·45° 로 붙는 현장 관습에서 왔다. 캔버스(L1)와 편집 도구(L2)가 함께
 * 읽으므로 편집 세션(`@/editor/state/store`)이 아니라 여기에 둔다.
 */
export const TWIN_SNAP_STEPS = {
  translate: SNAP_TRANSLATE,
  rotateDeg: SNAP_ROTATE_DEG,
  scale: SNAP_SCALE,
} as const;
