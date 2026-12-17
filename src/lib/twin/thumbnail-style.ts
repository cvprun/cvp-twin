/**
 * 카탈로그 썸네일의 그림을 정하는 값.
 *
 * 구울 때 쓰는 수를 한곳에 모은다. 여기의 값이 바뀌면 같은 에셋이 다른 그림으로 구워진다. 그래서 내장 에셋의 모습
 * 표지(`look`, `parametric/look.testing.ts`)가 이 객체를 재료로 삼고, 값을 고치면 모든 표지가 바뀐다.
 *
 * 순수 자료다. three 에 닿지 않으므로 화면이 없는 곳에서도 읽는다. 렌더러에 거는 일은 `asset-thumbnail.ts` 가 한다.
 * 그 파일은 그림을 정하는 수를 글자로 적지 않고 여기서 읽는다.
 */
export const THUMBNAIL_STYLE = {
  /**
   * 그리는 코드의 판. `asset-thumbnail.ts` 를 고쳐 그림이 달라지면(조명을 더하거나 그리는 순서를 바꾸는 등, 이 객체의
   * 값이 아닌 것) 올린다. 그러면 모든 표지가 바뀌어 받아 쓰는 쪽이 다시 굽는다.
   */
  revision: 1,
  /**
   * 출력 한 변(px). 카드가 56px 높이라 2배수로도 충분하지만, 목록 밀도가 바뀌거나 상세 패널에서 크게 볼 때를 감안해
   * 256 으로 둔다. WebP 로 10~15 KiB 수준이다.
   */
  size: 256,
  mime: 'image/webp',
  /** WebP 품질. 0.85 아래로 내리면 금속 면의 그라데이션에 띠가 보인다. */
  quality: 0.85,
  renderer: {
    antialias: true,
    /** 기기의 `devicePixelRatio` 를 따르지 않는다. 기기마다 다르면 같은 에셋이 관리자마다 다른 크기로 구워진다. */
    pixelRatio: 1,
  },
  camera: {
    /** 수직 화각(도). 좁을수록 원근 왜곡이 줄어 설비의 치수가 정직하게 읽힌다. */
    fov: 35,
    /** 화면 가장자리 여백 비율. 0 이면 실루엣이 잘린 것처럼 보인다. */
    margin: 0.08,
    /** 방위 · 고도(도). 3/4 뷰로 고정한다. */
    azimuth: 45,
    elevation: 30,
    /** 크기가 0 인 에셋(빈 지오메트리)에서 카메라가 대상 위에 겹치는 것을 막는 반지름. */
    minRadius: 0.05,
    /** 잘라내는 가까운 · 먼 면(m). */
    near: 0.01,
    far: 1000,
  },
  /** 뷰어와 같은 톤 커브 · 색 공간. 다르게 두면 카드에서 본 설비와 씬에 놓은 설비가 다른 색으로 보인다. */
  toneMapping: 'aces-filmic',
  exposure: 1,
  colorSpace: 'srgb',
  /** 배경의 불투명도. 0 이면 카드의 바탕색이 비친다. */
  clearAlpha: 0,
  /** 뷰어(TwinCanvas)와 같은 조명이다. */
  hemisphere: {sky: 0xffffff, ground: 0x1e293b, intensity: 1.15},
  sun: {color: 0xffffff, intensity: 1.5, position: [12, 20, 9]},
  fill: {color: 0xbfdbfe, intensity: 0.35, position: [-10, 6, -8]},
  /** 환경맵. 스튜디오 룸(`RoomEnvironment`)이다. 금속 재질이 반사할 것을 준다. */
  environment: 'room',
  /** 환경맵을 흐리는 정도. */
  environmentBlur: 0.04,
} as const;

export type ThumbnailStyle = typeof THUMBNAIL_STYLE;
