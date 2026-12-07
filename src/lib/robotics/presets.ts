/**
 * 기종 프리셋 — 관절 트리(URDF 값)·관절 한계·도구·외형 치수.
 *
 * `rb10-1300`: Rainbow Robotics RB10-1300. 관절 원점·축은 공식 URDF(`rb10_1300e.urdf`)
 * 그대로다. 데이터셋(AI-Hub 71939) 교시점 2,900여 쌍으로 확인한 사실(2026-10-12):
 * - 관절 부호는 여섯 축 모두 URDF 축의 오른손 회전과 같다(+1).
 * - 기록된 TCP 자세는 URDF 의 `tcp` 링크(플랜지에서 0.1153 m) 그 자체다 — 토치 오프셋이
 *   얹히지 않았다. 그래서 기본 도구 변환은 항등이고, 자세 오차 중앙값 0.044°.
 * - 위치는 공칭 URDF 와 교정된 실기의 차이로 2~3 mm 어긋난다. 테스트 기준은 5 mm 다.
 *
 * 이 파일은 `cli/src/robotics/presets.ts` 와 글자 그대로 같다. import 를 두지 않는다 —
 * 체인 타입은 구조적으로 같은 모양을 여기서 다시 적는다.
 */

type Vec3 = [number, number, number];
type Mat3 = [number, number, number, number, number, number, number, number, number];

interface PresetJoint {
  origin: Vec3;
  axis: 'x' | 'y' | 'z';
  sign: 1 | -1;
}

export interface RobotPreset {
  /** 표시 이름(기종 코드). */
  label: string;
  chain: {joints: PresetJoint[]; flange: Vec3};
  /** 관절별 [min, max](도). */
  limitsDeg: [number, number][];
  /** 플랜지 → TCP 기본 변환. */
  tool: {offset: Vec3; rotation: Mat3};
  /** 외형 치수(m). 실측이 아니라 사진 비례다 — 기구학과 무관하게 그림에만 쓴다. */
  links: {
    baseRadius: number;
    baseHeight: number;
    shoulderRadius: number;
    upperArmWidth: number;
    foreArmWidth: number;
    wristRadius: number;
    flangeRadius: number;
  };
  /** 공칭 리치(m). 카탈로그 표기용. */
  reach: number;
}

const IDENTITY: Mat3 = [1, 0, 0, 0, 1, 0, 0, 0, 1];

export const ROBOT_PRESET_IDS = ['rb10-1300'] as const;
export type RobotPresetId = (typeof ROBOT_PRESET_IDS)[number];

export const ROBOT_PRESETS: Record<RobotPresetId, RobotPreset> = {
  'rb10-1300': {
    label: 'RB10-1300',
    chain: {
      joints: [
        {origin: [0, 0, 0], axis: 'z', sign: 1},
        {origin: [0, 0, 0.197], axis: 'y', sign: 1},
        {origin: [0, -0.1875, 0.6127], axis: 'y', sign: 1},
        {origin: [0, 0.1484, 0.57015], axis: 'y', sign: 1},
        {origin: [0, -0.11715, 0], axis: 'z', sign: 1},
        {origin: [0, 0, 0.11715], axis: 'y', sign: 1},
      ],
      flange: [0, -0.1153, 0],
    },
    // 컨트롤러 한계는 ±360 에 가깝고, 데이터에도 −219°·444° 같은 감긴 각이 있다.
    limitsDeg: [
      [-360, 360],
      [-360, 360],
      [-360, 360],
      [-360, 360],
      [-360, 360],
      [-360, 360],
    ],
    tool: {offset: [0, 0, 0], rotation: [...IDENTITY] as Mat3},
    links: {
      baseRadius: 0.09,
      baseHeight: 0.12,
      shoulderRadius: 0.075,
      upperArmWidth: 0.12,
      foreArmWidth: 0.1,
      wristRadius: 0.055,
      flangeRadius: 0.04,
    },
    reach: 1.3,
  },
};

export function isRobotPresetId(value: unknown): value is RobotPresetId {
  return (
    typeof value === 'string' && (ROBOT_PRESET_IDS as readonly string[]).includes(value)
  );
}
