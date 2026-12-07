/**
 * 하늘 프리셋 표.
 *
 * 값을 빌더가 아니라 여기에 둔 이유는, "맑음" 이 무엇인가가 하늘 셰이더 계수·태양
 * 색·반구광·안개색 다섯 곳에 걸쳐 있기 때문이다. 빌더가 이 다섯을 들고 있으면
 * 프리셋을 하나 더할 때마다 빌더를 고쳐야 하고, 뷰어는 빌더가 무엇을 의도했는지
 * 알 수 없다.
 *
 * `three/addons/objects/Sky.js` 의 Preetham 모델을 쓴다 — 텍스처 파일이 없어
 * 번들과 라이선스 부담이 없고, 태양 위치만 주면 노을까지 물리적으로 나온다.
 */
import type {SkyPreset} from '@/lib/twin/parametric/types';

export interface SkyPresetSpec {
  /**
   * `false` 면 하늘 셰이더를 세우지 않는다(`studio`). 스튜디오는 현장이 아니라
   * 촬영장이라 태양이 없어야 한다 — 카탈로그 카드와 같은 빛이다.
   */
  dome: boolean;
  /** Preetham 계수. 탁도는 `haze` 가 한 번 더 조절한다. */
  turbidity: number;
  rayleigh: number;
  mieCoefficient: number;
  mieDirectionalG: number;
  /** 태양 방향광. */
  sunColor: number;
  sunIntensity: number;
  /** 반구광 — 하늘색이 위, 지면 반사색이 아래. */
  skyColor: number;
  groundColor: number;
  hemiIntensity: number;
  /** 안개색. 지평선과 같은 색이어야 원경이 하늘에 녹는다. */
  fogColor: number;
  /**
   * 안개 밀도의 기준값(`FogExp2`). `haze` 0..1 이 이 값을 0..1 배로 조절한다.
   * 0.012 는 400 m 바닥의 끝이 거의 하늘색이 되는 값이다.
   */
  fogDensity: number;
  /** `dome: false` 일 때 씬 배경으로 쓰는 단색. */
  backgroundColor: number;
  /** 프리셋이 권하는 톤매핑 노출. 빌더 파라미터가 이 값을 곱한다. */
  exposure: number;
}

export const SKY_PRESETS: Record<SkyPreset, SkyPresetSpec> = {
  // 맑은 대낮. 그림자가 가장 또렷해 설비의 형태가 제일 잘 읽힌다.
  clear: {
    dome: true,
    turbidity: 3,
    rayleigh: 1.4,
    mieCoefficient: 0.005,
    mieDirectionalG: 0.8,
    sunColor: 0xfff4e0,
    sunIntensity: 2.4,
    skyColor: 0xbfdcff,
    groundColor: 0x6b7280,
    hemiIntensity: 0.7,
    fogColor: 0xc7dcf5,
    fogDensity: 0.0035,
    backgroundColor: 0x9dc4ef,
    exposure: 1,
  },
  // 흐림. 태양이 구름에 퍼져 그림자가 옅고 그늘이 밝다 — 실내 조명과 가장 잘 섞인다.
  overcast: {
    dome: true,
    turbidity: 12,
    rayleigh: 0.6,
    mieCoefficient: 0.02,
    mieDirectionalG: 0.6,
    sunColor: 0xe8eef5,
    sunIntensity: 1.1,
    skyColor: 0xd5dde6,
    groundColor: 0x7c8694,
    hemiIntensity: 1.15,
    fogColor: 0xcfd8e3,
    fogDensity: 0.006,
    backgroundColor: 0xc2cbd6,
    exposure: 1.05,
  },
  // 노을. 태양 고도를 낮춰야 제 맛이 나므로 빌더 기본값이 15° 로 내려간다.
  sunset: {
    dome: true,
    turbidity: 8,
    rayleigh: 2.6,
    mieCoefficient: 0.008,
    mieDirectionalG: 0.86,
    sunColor: 0xffb066,
    sunIntensity: 1.8,
    skyColor: 0xf0a878,
    groundColor: 0x4a4038,
    hemiIntensity: 0.55,
    fogColor: 0xe0a07a,
    fogDensity: 0.005,
    backgroundColor: 0xd98f5e,
    exposure: 1.1,
  },
  // 야간. 태양을 지평선 아래로 두는 대신 달빛 세기로 낮춘다 — Preetham 은 태양이
  // 지면 아래로 내려가면 하늘이 통째로 검어져 아무것도 안 보인다.
  night: {
    dome: false,
    turbidity: 2,
    rayleigh: 0.3,
    mieCoefficient: 0.003,
    mieDirectionalG: 0.7,
    sunColor: 0xaec6ff,
    sunIntensity: 0.35,
    skyColor: 0x1b2a44,
    groundColor: 0x0b1220,
    hemiIntensity: 0.5,
    fogColor: 0x111a2b,
    fogDensity: 0.008,
    backgroundColor: 0x0a121f,
    exposure: 1.25,
  },
  // 스튜디오. 하늘도 태양도 없이 사방에서 고르게 든다 — 형태만 보고 싶을 때,
  // 그리고 카탈로그 카드가 쓰는 빛이다.
  studio: {
    dome: false,
    turbidity: 0,
    rayleigh: 0,
    mieCoefficient: 0,
    mieDirectionalG: 0,
    sunColor: 0xffffff,
    sunIntensity: 1.2,
    skyColor: 0xffffff,
    groundColor: 0x9aa4b2,
    hemiIntensity: 1.3,
    fogColor: 0xe8ecf1,
    fogDensity: 0,
    backgroundColor: 0xe8ecf1,
    exposure: 1,
  },
};

/**
 * 태양 고도·방위(도) → 방향 단위 벡터.
 *
 * 방위 0 은 +Z(씬의 "남쪽"), 시계 방향으로 돈다. 빌더의 기즈모와 스테이지의 광원이
 * 같은 함수를 써야 화살표가 가리키는 쪽에서 그림자가 진다.
 */
export function sunDirection(
  elevationDeg: number,
  azimuthDeg: number
): [number, number, number] {
  const el = (elevationDeg * Math.PI) / 180;
  const az = (azimuthDeg * Math.PI) / 180;
  const horizontal = Math.cos(el);
  return [horizontal * Math.sin(az), Math.sin(el), horizontal * Math.cos(az)];
}
