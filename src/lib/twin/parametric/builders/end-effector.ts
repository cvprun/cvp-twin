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
 */
export function appendEndEffector(
  mesh: MeshBuilder,
  tool: ToolKind,
  frame: EffectorFrame
): void {
  const {at, forward, lateral, rotation} = frame;
  const s = frame.scale;

  switch (tool) {
    case 'none':
      return;

    case 'gripper': {
      mesh.material('accent');
      mesh.box(0.11 * s, 0.09 * s, 0.1 * s, {
        at: step(at, forward, 0.055 * s),
        rotation,
      });
      // 패드만 rubber 로 빼면 툴 끝(TCP)이 어디까지인지 한눈에 읽힌다.
      const fingerBase = step(at, forward, 0.1 * s);
      const fingerLen = 0.13 * s;
      for (const side of [1, -1]) {
        const centre = step(
          step(fingerBase, forward, fingerLen / 2),
          lateral,
          0.045 * s * side
        );
        mesh.material('metal');
        mesh.box(0.03 * s, fingerLen, 0.05 * s, {at: centre, rotation});
        mesh.material('rubber');
        mesh.box(0.014 * s, fingerLen * 0.7, 0.04 * s, {
          at: step(centre, lateral, -0.023 * s * side),
          rotation,
        });
      }
      return;
    }

    case 'suction': {
      // 마운트 플레이트 + 벨로우즈 + 컵 4개. 컵을 모서리에 두려면 lateral 과
      // 수직인 두 번째 바닥 축이 필요한데, 빌더에게 하나 더 요구하는 대신
      // 외적으로 여기서 만든다.
      const binormal = cross(forward, lateral);
      mesh.material('metal');
      mesh.box(0.15 * s, 0.03 * s, 0.15 * s, {
        at: step(at, forward, 0.015 * s),
        rotation,
      });
      mesh.material('rubber');
      mesh.cylinder(0.035 * s, 0.045 * s, 0.08 * s, {
        at: step(at, forward, 0.07 * s),
        rotation,
        segments: 10,
      });
      for (const [u, v] of [
        [1, 1],
        [1, -1],
        [-1, 1],
        [-1, -1],
      ] as const) {
        const corner = step(
          step(step(at, forward, 0.155 * s), lateral, 0.05 * s * u),
          binormal,
          0.05 * s * v
        );
        mesh.material('metal');
        mesh.cylinder(0.008 * s, 0.008 * s, 0.05 * s, {
          at: corner,
          rotation,
          segments: 8,
        });
        // 컵 입구가 도구 끝(로컬 +Y = forward)을 향하므로 넓은 쪽이 top 이다.
        mesh.material('rubber');
        mesh.cylinder(0.032 * s, 0.016 * s, 0.03 * s, {
          at: step(corner, forward, 0.035 * s),
          rotation,
          segments: 10,
        });
      }
      return;
    }

    case 'welder': {
      mesh.material('metal');
      mesh.box(0.08 * s, 0.06 * s, 0.08 * s, {
        at: step(at, forward, 0.03 * s),
        rotation,
      });
      mesh.material('accent');
      mesh.cylinder(0.022 * s, 0.028 * s, 0.12 * s, {
        at: step(at, forward, 0.12 * s),
        rotation,
        segments: 10,
      });
      mesh.material('metal');
      mesh.cylinder(0.01 * s, 0.02 * s, 0.06 * s, {
        at: step(at, forward, 0.21 * s),
        rotation,
        segments: 10,
      });
      // 노즐 끝만 warning — 용접 토치는 끝점이 곧 작업점이라, 배치 검토에서
      // 어디가 닿는지가 이 도구의 존재 이유다.
      mesh.material('warning');
      mesh.cylinder(0.004 * s, 0.007 * s, 0.02 * s, {
        at: step(at, forward, 0.25 * s),
        rotation,
        segments: 8,
      });
      return;
    }
  }
}
