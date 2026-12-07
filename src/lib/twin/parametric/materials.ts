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
};
