import type {MaterialKey} from '@/lib/twin/parametric/types';

/**
 * 재질 키 → 기본 색.
 *
 * 빌더가 색을 직접 들고 있지 않은 이유는 상태 표시 때문이다. 알람이 걸린 설비는
 * 프레임이 붉게 물들어야 하는데, 색이 지오메트리에 고정되어 있으면 그 순간 지오메트리를
 * 다시 만들어야 한다. 빌더는 "여기는 벨트"까지만 말하고 칠은 뷰어가 정한다.
 */
export const MATERIAL_COLORS: Record<MaterialKey, string> = {
  frame: '#64748b',
  belt: '#334155',
  metal: '#94a3b8',
  accent: '#0ea5e9',
  floor: '#475569',
  warning: '#f59e0b',
  glass: '#7dd3fc',
  rubber: '#1f2937',
  // 사람(person 카테고리) 전용. 설비 팔레트(슬레이트·강철)로 사람을 칠하면 로봇과
  // 구별되지 않아, 살색과 작업복색을 따로 둔다.
  skin: '#d9a98b',
  cloth: '#2f4f7f',
  // 꺼진 화면. 영상이 붙으면 뷰어가 그 위에 텍스처 평면을 얹으므로, 이 색은
  // 바인딩이 없거나 영상이 오기 전의 검은 유리다.
  screen: '#0b1120',
  // 켜진 천장 등기구. 뷰어가 emissive 로 올려 실내에 "불이 들어와 있다" 를 만든다.
  lamp: '#fef3c7',
  foliage: '#3f6f3a',
  paint: '#e5e7eb',
  steel: '#3b4554',
  chrome: '#dfe5ec',
  housing: '#c9ced2',
  safety: '#ea6a1a',
  signal: '#d42a2a',
  wood: '#b48a58',
  concrete: '#9c9fa1',
  led: '#22c55e',
};

/** 재질별 거칠기·금속성. 산업 설비가 플라스틱처럼 보이지 않게 하는 최소값이다. */
export const MATERIAL_SURFACE: Record<
  MaterialKey,
  {metalness: number; roughness: number}
> = {
  frame: {metalness: 0.35, roughness: 0.65},
  belt: {metalness: 0.05, roughness: 0.9},
  metal: {metalness: 0.8, roughness: 0.35},
  accent: {metalness: 0.3, roughness: 0.5},
  floor: {metalness: 0.0, roughness: 0.95},
  warning: {metalness: 0.2, roughness: 0.6},
  glass: {metalness: 0.1, roughness: 0.1},
  rubber: {metalness: 0.0, roughness: 0.95},
  skin: {metalness: 0.0, roughness: 0.85},
  cloth: {metalness: 0.0, roughness: 0.95},
  screen: {metalness: 0.4, roughness: 0.2},
  // 등기구 커버는 확산 플라스틱이다 — 반사가 있으면 조명이 아니라 유리로 읽힌다.
  lamp: {metalness: 0.0, roughness: 0.6},
  foliage: {metalness: 0.0, roughness: 1.0},
  paint: {metalness: 0.0, roughness: 0.8},
  steel: {metalness: 0.6, roughness: 0.45},
  chrome: {metalness: 1.0, roughness: 0.16},
  // 분체 도장 판금. 금속성을 낮게 두어야 밝은 회색이 은색 금속이 아니라 칠한 면으로 읽힌다.
  housing: {metalness: 0.1, roughness: 0.42},
  safety: {metalness: 0.2, roughness: 0.48},
  signal: {metalness: 0.1, roughness: 0.4},
  wood: {metalness: 0.0, roughness: 0.85},
  concrete: {metalness: 0.0, roughness: 0.95},
  led: {metalness: 0.0, roughness: 0.4},
};

/**
 * 스스로 빛나는 재질과 세기. 상태색(알람의 붉은 기운)은 이 재질들을 덮지 않는다 — 알람마다 실내 조명과 표시등이
 * 꺼졌다 켜지면 무엇이 알람인지 읽히지 않는다.
 */
export const MATERIAL_EMISSIVE: Partial<Record<MaterialKey, number>> = {
  lamp: 1.2,
  led: 1.4,
};

/**
 * 비쳐 보이는 재질과 불투명도. 창 · 캐빈 유리가 불투명한 하늘색 판이면 벽처럼 읽혀, 운전석 · 감시실 안이 보이지
 * 않는다.
 */
export const MATERIAL_OPACITY: Partial<Record<MaterialKey, number>> = {
  glass: 0.45,
};
