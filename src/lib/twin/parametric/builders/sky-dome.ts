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
 * 로드맵: `app.cvp.run/docs/plans/twin-environment-catalog-roadmap.md`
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

    // 기즈모. 밑동에서 태양 방향으로 뻗은 팔 끝에 구슬이 앉는다 — 슬라이더를 움직이면
    // 구슬이 돌고, 그 반대쪽으로 그림자가 진다.
    const dir = sunDirection(sunElevation, sunAzimuth);
    const tip: Vec3 = [
      dir[0] * GIZMO_ARM,
      GIZMO_BASE + dir[1] * GIZMO_ARM,
      dir[2] * GIZMO_ARM,
    ];

    // 밑동 기둥.
    b.material('metal').cylinder(GIZMO_ROD, GIZMO_ROD, GIZMO_BASE, {
      at: [0, GIZMO_BASE / 2, 0],
      segments: 8,
    });
    // 팔은 밑동과 구슬 사이를 잇는 가는 상자다. 회전 순서는 빌더 규약(Ry·Rx·Rz)이라
    // 방위를 먼저 주고 고도를 얹으면 +Z 로 뻗은 막대가 태양 쪽을 가리킨다.
    const armLength = Math.hypot(tip[0], tip[1] - GIZMO_BASE, tip[2]);
    const armRotation = {
      x: -Math.asin((tip[1] - GIZMO_BASE) / Math.max(armLength, 1e-6)),
      y: Math.atan2(tip[0], tip[2]),
    };
    b.material('accent').box(GIZMO_ROD, GIZMO_ROD, armLength, {
      at: [tip[0] / 2, (GIZMO_BASE + tip[1]) / 2, tip[2] / 2],
      rotation: armRotation,
    });
    // 태양 표시는 원뿔 둘을 맞붙인 마름모다. `MeshBuilder` 에 구가 없고, 이 크기에서
    // 마름모와 구는 실루엣이 같다.
    b.material('warning')
      .cylinder(0, GIZMO_SUN_R, GIZMO_SUN_R, {
        at: [tip[0], tip[1] + GIZMO_SUN_R / 2, tip[2]],
        segments: 10,
        caps: false,
      })
      .cylinder(GIZMO_SUN_R, 0, GIZMO_SUN_R, {
        at: [tip[0], tip[1] - GIZMO_SUN_R / 2, tip[2]],
        segments: 10,
        caps: false,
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
