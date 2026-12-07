import {sunDirection} from '@/lib/twin/environment/presets';
import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {
  ParametricBuilder,
  ParamValues,
  SkyPreset,
  Vec3,
} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 하늘돔 — 씬의 하늘·태양·안개·노출을 한 노드가 정한다.
 *
 * 설비가 아니라 **배경**이라 위치가 없다(`environment` 카테고리 규약: 씬에 하나,
 * 원점 고정, 피킹·맞춤 경계 제외). 지오메트리로 내는 것은 하늘 자체가 아니라
 * **태양 방향 기즈모** — 구 하나와 화살대다. 하늘은 셰이더고 그림자는 광원이라
 * 정점으로 표현할 수 없지만, 에디터에서 "빛이 어디서 오는가" 가 보이지 않으면
 * 슬라이더 두 개를 눈 감고 조작하는 셈이 된다. 기즈모는 뷰어·몰입에서 숨는다.
 *
 * 기즈모는 받침 위 기둥에서 태양 쪽으로 뻗은 팔, 팔 끝의 빛나는 태양 구슬과 고리, 그리고
 * 태양 아래 바닥 점까지 떨어지는 점선과 그 점을 잇는 바닥 방위선이다 — 위에서 보면 방위가,
 * 옆에서 보면 고도가 읽힌다.
 */
export const SKY_DOME_ID = 'sky-dome';

export const SKY_PRESET_OPTIONS = [
  'clear',
  'overcast',
  'sunset',
  'night',
  'studio',
] as const;

/** 기즈모가 서는 높이(m). 사람 키보다 높아 설비에 묻히지 않는다. */
const GIZMO_BASE = 2.2;
/** 태양 구슬까지의 팔 길이(m). */
const GIZMO_ARM = 1.6;
/** 태양 표시의 바깥 반지름(고리 끝까지). */
const GIZMO_SUN_R = 0.22;
const GIZMO_ROD = 0.05;

const skyDome: ParametricBuilder = {
  id: SKY_DOME_ID,
  nameKey: 'skyDome',
  category: 'environment',
  tags: ['sky', 'sun', 'light', 'weather', 'outdoor', 'fog', 'shadow'],
  params: {
    preset: {
      kind: 'enum',
      labelKey: 'preset',
      default: 'clear',
      options: SKY_PRESET_OPTIONS,
    },
    sunElevation: {
      kind: 'number',
      labelKey: 'sunElevation',
      // 45° 는 그림자가 물체 길이만큼 지는 각이다 — 형태가 가장 잘 읽힌다.
      default: 45,
      // 0° 는 지평선이다. Preetham 은 태양이 그 아래로 가면 하늘이 통째로 검어지므로
      // 5° 에서 멈춘다 — 밤은 `night` 프리셋이 세기로 만든다.
      min: 5,
      max: 90,
      step: 1,
      unit: 'deg',
    },
    sunAzimuth: {
      kind: 'number',
      labelKey: 'sunAzimuth',
      default: 135,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
    haze: {kind: 'number', labelKey: 'haze', default: 0.25, min: 0, max: 1, step: 0.05},
    exposure: {
      kind: 'number',
      labelKey: 'exposure',
      default: 1,
      min: 0.5,
      max: 2,
      step: 0.05,
    },
    shadows: {kind: 'boolean', labelKey: 'shadows', default: true},
  },

  build(params: ParamValues) {
    const preset = pick<SkyPreset>(params.preset, SKY_PRESET_OPTIONS, 'clear');
    const sunElevation = num(params.sunElevation, 45);
    const sunAzimuth = num(params.sunAzimuth, 135);
    const b = new MeshBuilder();

    // 기즈모. 밑동에서 태양 방향으로 뻗은 팔 끝에 태양 구슬이 앉는다 — 슬라이더를 움직이면
    // 구슬이 돌고, 그 반대쪽으로 그림자가 진다.
    const dir = sunDirection(sunElevation, sunAzimuth);
    const tip: Vec3 = [
      dir[0] * GIZMO_ARM,
      GIZMO_BASE + dir[1] * GIZMO_ARM,
      dir[2] * GIZMO_ARM,
    ];
    const pivot: Vec3 = [0, GIZMO_BASE, 0];

    // 받침 · 기둥. 받침 반지름은 이전의 기둥 굵기에서 크게 벗어나지 않는다 — 기즈모의 경계도
    // 에디터 선택 상자가 기대는 값이다.
    b.material('steel').cylinder(0.075, 0.08, 0.03, {at: [0, 0.015, 0], segments: 10});
    b.material('metal').cylinder(GIZMO_ROD * 0.7, GIZMO_ROD, GIZMO_BASE - 0.03, {
      at: [0, 0.03 + (GIZMO_BASE - 0.03) / 2, 0],
      segments: 8,
      caps: false,
    });
    // 고도 읽기 — 태양에서 바닥으로 떨어지는 점선. 팔의 기울기만으로는 30° 와 45° 가 잘
    // 구별되지 않지만, 바닥 점과 수직선이 있으면 높이와 거리가 한눈에 비교된다.
    const dashes = 5;
    const drop = tip[1] - GIZMO_SUN_R;
    for (let i = 0; i < dashes; i++) {
      const y0 = (drop * (i + 0.2)) / dashes;
      const y1 = (drop * (i + 0.7)) / dashes;
      b.cylinderBetween([tip[0], y0, tip[2]], [tip[0], y1, tip[2]], 0.008, {
        segments: 4,
        caps: false,
      });
    }

    // 팔과 바닥의 방위선 — 같은 색이라 "팔이 가리키는 방향 = 바닥 선의 방향" 으로 읽힌다.
    b.material('accent');
    b.cylinderBetween(pivot, tip, GIZMO_ROD * 0.45, {segments: 8, caps: false});
    b.cylinder(GIZMO_ROD * 0.75, GIZMO_ROD * 0.75, 0.05, {at: pivot, segments: 8});
    b.beam([0, 0.004, 0], [tip[0], 0.004, tip[2]], 0.025, {depth: 0.006});
    b.cylinder(0.05, 0.05, 0.006, {at: [tip[0], 0.004, tip[2]], segments: 10});

    // 태양 — 스스로 빛나는 구슬과 수평 고리. 고리는 구슬 반지름 안쪽 높이라 맨 위 점은 늘
    // 구슬 꼭대기다(태양 위치를 읽는 시험이 거기 기댄다).
    b.material('lamp').sphere(GIZMO_SUN_R * 0.72, {at: tip, segments: 10, rings: 6});
    b.material('warning').torus(GIZMO_SUN_R * 0.9, GIZMO_SUN_R * 0.09, {
      at: tip,
      segments: 16,
      tubeSegments: 4,
    });

    return b
      .environment({
        gizmo: true,
        sky: {
          preset,
          sunElevation,
          sunAzimuth,
          haze: num(params.haze, 0.25),
          exposure: num(params.exposure, 1),
          shadows: bool(params.shadows, true),
        },
      })
      .finish();
  },
};

export default skyDome;
