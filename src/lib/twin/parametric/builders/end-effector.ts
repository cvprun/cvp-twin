/**
 * 로봇팔 공용 엔드 이펙터(손끝 도구).
 *
 * 도구 메시를 빌더마다 그리면 같은 그리퍼가 팔마다 조금씩 다르게 생기고,
 * 도구를 하나 추가할 때 로봇팔 전부를 고쳐야 한다. 그래서 도구는 이 모듈이
 * 그리고, 빌더는 플랜지 끝의 좌표계(위치·방향·회전)만 넘긴다.
 */
import type {MeshBuilder, Rotation} from '@/lib/twin/parametric/mesh';
import type {ParamDef, Vec3} from '@/lib/twin/parametric/types';

export const TOOL_OPTIONS = ['none', 'gripper', 'suction', 'welder'] as const;

export type ToolKind = (typeof TOOL_OPTIONS)[number];

/**
 * `tool` enum 파라미터 정의. 정의를 이 모듈이 들고 있어야 옵션을 추가할 때
 * 파라미터 폼·i18n 키·메시가 같이 움직인다. 기본 도구만 빌더마다 다르다 —
 * 팔레타이저·델타는 석션이 실물의 기본이다.
 */
export function toolParam(defaultTool: ToolKind): ParamDef {
  return {
    kind: 'enum',
    labelKey: 'tool',
    default: defaultTool,
    options: TOOL_OPTIONS,
  };
}

/** 플랜지 끝의 좌표계. 빌더가 관절 계산에서 이미 들고 있는 값들이다. */
export interface EffectorFrame {
  /** 플랜지 면 중심(도구 뿌리). */
  at: Vec3;
  /** 도구가 뻗는 방향. 단위 벡터. */
  forward: Vec3;
  /** 그리퍼 손가락이 벌어지는 방향. forward 와 수직인 단위 벡터. */
  lateral: Vec3;
  /** 로컬 +Y 를 forward 로, 로컬 +X 를 lateral 로 보내는 회전. */
  rotation: Rotation;
  /** 도구 전체 배율. 대개 팔의 리치에 비례시킨다. */
  scale: number;
}

/**
 * 플랜지에서 도구 끝까지의 길이. 바닥 리밋은 메시를 만들기 **전에** 관절각을
 * 접어야 하므로, 길이만 따로 묻는 경로가 필요하다. `none` 도 0 이 아닌 이유는
 * 플랜지 자체의 여유고 — 0 으로 두면 팔을 끝까지 숙였을 때 플랜지 면이 바닥에
 * 정확히 닿아 z-fighting 이 생긴다.
 */
export function toolSpan(tool: ToolKind, scale: number): number {
  switch (tool) {
    case 'gripper':
      return 0.27 * scale;
    case 'suction':
      return 0.21 * scale;
    case 'welder':
      return 0.26 * scale;
    case 'none':
      return 0.06 * scale;
  }
}

function step(from: Vec3, d: Vec3, t: number): Vec3 {
  return [from[0] + d[0] * t, from[1] + d[1] * t, from[2] + d[2] * t];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

/**
 * 플랜지에 도구를 얹는다. 파트의 길이 축(로컬 Y)이 forward 를 향하도록 전부
 * `frame.rotation` 으로 돌린다. `none` 은 아무것도 그리지 않는다 — 플랜지는
 * 팔의 일부라 빌더가 이미 그렸다.
 *
 * 도구마다 뿌리에 같은 어댑터 원판(ISO 플랜지 짝)을 둔다. 팔마다 플랜지 지름이
 * 달라도 도구가 "볼트로 물린 부품" 으로 읽히게 하는 이음매다.
 */
export function appendEndEffector(
  mesh: MeshBuilder,
  tool: ToolKind,
  frame: EffectorFrame
): void {
  const {at, forward, lateral, rotation} = frame;
  const s = frame.scale;
  // 손가락 · 컵을 lateral 과 수직인 두 번째 축에도 벌려 놓으려면 축이 하나 더
  // 필요하다. 빌더에게 요구하는 대신 외적으로 여기서 만든다.
  const binormal = cross(forward, lateral);
  /** 도구 좌표(forward · lateral · binormal 성분) → 월드. */
  const local = (f: number, l = 0, b = 0): Vec3 =>
    step(step(step(at, forward, f * s), lateral, l * s), binormal, b * s);

  if (tool === 'none') {
    return;
  }

  mesh.material('steel');
  mesh.cylinder(0.046 * s, 0.046 * s, 0.012 * s, {
    at: local(0.006),
    rotation,
    segments: 16,
  });

  switch (tool) {
    case 'gripper': {
      // 평행 그리퍼 — 몸체 · 가이드 레일 · 조(jaw) 둘. 패드만 rubber 로 빼면 툴
      // 끝(TCP)이 어디까지인지 한눈에 읽힌다.
      mesh.material('metal');
      mesh.bevelBox(0.13 * s, 0.07 * s, 0.09 * s, {
        at: local(0.047),
        rotation,
        bevel: 0.008 * s,
      });
      mesh.box(0.06 * s, 0.03 * s, 0.002 * s, {
        at: local(0.047, 0, 0.046),
        rotation,
        material: 'accent',
      });
      mesh.material('chrome');
      mesh.box(0.14 * s, 0.012 * s, 0.03 * s, {at: local(0.087), rotation});
      // 공압 피팅 둘 — 몸체 옆구리에서 binormal 쪽으로.
      for (const l of [0.03, -0.03]) {
        mesh.cylinderBetween(local(0.04, l, 0.045), local(0.04, l, 0.062), 0.007 * s, {
          segments: 8,
        });
      }
      for (const side of [1, -1]) {
        mesh.material('steel');
        mesh.box(0.032 * s, 0.022 * s, 0.056 * s, {
          at: local(0.104, 0.042 * side),
          rotation,
        });
        mesh.material('metal');
        mesh.box(0.02 * s, 0.14 * s, 0.044 * s, {
          at: local(0.185, 0.047 * side),
          rotation,
        });
        mesh.material('rubber');
        mesh.box(0.008 * s, 0.075 * s, 0.036 * s, {
          at: local(0.215, 0.033 * side),
          rotation,
        });
      }
      return;
    }

    case 'suction': {
      // 진공 이젝터 블록 + 십자 프로파일(스파이더) + 팔 끝마다 벨로우즈 컵.
      mesh.material('metal');
      mesh.bevelBox(0.075 * s, 0.04 * s, 0.075 * s, {
        at: local(0.032),
        rotation,
        bevel: 0.006 * s,
      });
      mesh.cylinderBetween(local(0.03, 0, 0.037), local(0.03, 0, 0.058), 0.008 * s, {
        segments: 8,
        material: 'chrome',
      });
      mesh.box(0.17 * s, 0.02 * s, 0.032 * s, {at: local(0.062), rotation});
      mesh.box(0.032 * s, 0.02 * s, 0.17 * s, {at: local(0.062), rotation});
      for (const [l, b] of [
        [0.066, 0],
        [-0.066, 0],
        [0, 0.066],
        [0, -0.066],
      ] as const) {
        mesh.cylinderBetween(local(0.07, l, b), local(0.137, l, b), 0.007 * s, {
          segments: 8,
          caps: false,
          material: 'chrome',
        });
        // 주름 한 마디 + 넓게 벌어진 입술. 입구가 도구 끝(로컬 +Y = forward)을 향하고,
        // 입 안은 얕게 막아 아래에서 올려다봐도 컵이 속 빈 껍데기로 보이지 않는다.
        mesh.lathe(
          [
            [0, 0],
            [0.011 * s, 0],
            [0.017 * s, 0.015 * s],
            [0.012 * s, 0.03 * s],
            [0.029 * s, 0.064 * s],
            [0.031 * s, 0.07 * s],
            [0, 0.066 * s],
          ],
          {
            at: local(0.135, l, b),
            rotation,
            segments: 10,
            crease: 60,
            material: 'rubber',
          }
        );
      }
      return;
    }

    case 'welder': {
      // 브래킷 → 충돌 센서 → 절연 넥 → 노즐 → 팁. 노즐 끝만 warning — 용접 토치는
      // 끝점이 곧 작업점이라, 배치 검토에서 어디가 닿는지가 이 도구의 존재 이유다.
      mesh.material('metal');
      mesh.bevelBox(0.075 * s, 0.035 * s, 0.075 * s, {
        at: local(0.03),
        rotation,
        bevel: 0.006 * s,
      });
      mesh.material('steel');
      mesh.cylinder(0.03 * s, 0.032 * s, 0.04 * s, {
        at: local(0.067),
        rotation,
        segments: 12,
      });
      mesh.cylinder(0.034 * s, 0.034 * s, 0.006 * s, {
        at: local(0.08),
        rotation,
        segments: 12,
        material: 'chrome',
      });
      mesh.lathe(
        [
          [0.024 * s, 0.083 * s],
          [0.022 * s, 0.1 * s],
          [0.019 * s, 0.19 * s],
          [0.017 * s, 0.2 * s],
        ],
        {at, rotation, segments: 12, material: 'rubber'}
      );
      mesh.lathe(
        [
          [0.018 * s, 0.198 * s],
          [0.016 * s, 0.235 * s],
          [0.011 * s, 0.243 * s],
          [0, 0.243 * s],
        ],
        {at, rotation, segments: 12, material: 'chrome'}
      );
      mesh.cylinder(0.003 * s, 0.005 * s, 0.017 * s, {
        at: local(0.2505),
        rotation,
        segments: 8,
        material: 'warning',
      });
      // 토치 케이블 글랜드 — 브래킷 옆구리. 없으면 토치가 전원 없는 막대로 읽힌다.
      mesh.cylinderBetween(local(0.03, 0, 0.037), local(0.03, 0, 0.06), 0.012 * s, {
        segments: 10,
        material: 'rubber',
      });
      return;
    }
  }
}
