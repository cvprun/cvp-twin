import {forwardFrames, mat3Apply, toolWithLength} from '@/lib/robotics/chain';
import {ROBOT_PRESETS, ROBOT_PRESET_IDS, isRobotPresetId} from '@/lib/robotics/presets';
import {MeshBuilder, type Rotation} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {eulerOf, type Basis, type P3} from '@/lib/twin/parametric/builders/arm-chain';
import {
  TOOL_OPTIONS,
  appendEndEffector,
  toolParam,
} from '@/lib/twin/parametric/builders/end-effector';
import {num, pick} from '@/lib/twin/parametric/builders/shared';

/**
 * 기구학 협동로봇 — 기종 프리셋의 관절 트리(URDF)로 그리는 6축 팔.
 *
 * `cobot-arm` 과 갈라지는 지점은 하나다: 링크 길이가 `reach` 의 비율이 아니라
 * **실 기종의 관절 원점**이고, 메시가 `lib/robotics` 의 FK 틀을 따라 조립된다. 그래서
 * 관절각을 넣으면 플랜지가 실물과 같은 자리에 오고, 그 FK 가 낸 TCP 를 `anchors.tcp`
 * 로 내보낸다 — "화면의 토치 끝 == 계산한 TCP" 가 한 함수에서 성립한다(로드맵 D6).
 *
 * 바닥 리밋을 두지 않는다. 실 로봇의 궤적을 그대로 보여 주는 빌더가 자세를 고치면
 * 화면이 거짓말을 한다(D4). 관절 범위도 ±360 — 데이터에는 감긴 각이 있다.
 *
 * 로봇 기준틀(Z-up) → 트윈(Y-up) 은 (x, y, z) → (x, z, −y) 다.
 */

function toYUp(v: readonly number[]): P3 {
  return [v[0], v[2], -v[1]];
}

function sub(a: P3, b: P3): P3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function add(a: P3, b: P3): P3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function scale(a: P3, k: number): P3 {
  return [a[0] * k, a[1] * k, a[2] * k];
}

function dot(a: P3, b: P3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function cross(a: P3, b: P3): P3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function normalize(a: P3): P3 {
  const length = Math.hypot(a[0], a[1], a[2]);
  return length < 1e-12 ? [0, 1, 0] : scale(a, 1 / length);
}

/** 로컬 +Y 가 `y` 를 향하는 정규직교 기저. 원통의 길이 축이 로컬 Y 다. */
function basisAlong(y: P3): Basis {
  const unitY = normalize(y);
  const hint: P3 = Math.abs(unitY[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const x = normalize(cross(hint, unitY));
  const z = cross(x, unitY);
  return {x, y: unitY, z};
}

function rotationAlong(y: P3): Rotation {
  return eulerOf(basisAlong(y));
}

const JOINT_DEFAULTS = [0, 0, 90, 0, 90, 0];

const jointParam = (index: number) => ({
  kind: 'number' as const,
  labelKey: `j${index + 1}`,
  default: JOINT_DEFAULTS[index],
  min: -360,
  max: 360,
  step: 1,
  unit: 'deg' as const,
});

const cobotKinematic: ParametricBuilder = {
  id: 'cobot-kinematic',
  nameKey: 'cobotKinematic',
  category: 'robot',
  tags: ['robot', 'cobot', 'collaborative', '6axis', 'arm', 'kinematic'],
  anim: [1, 2, 3, 4, 5, 6].map(index => ({
    name: `j${index}`,
    kind: 'joint' as const,
    quantum: 0.1,
  })),
  params: {
    model: {
      kind: 'enum',
      labelKey: 'model',
      default: 'rb10-1300',
      options: ROBOT_PRESET_IDS,
    },
    j1: jointParam(0),
    j2: jointParam(1),
    j3: jointParam(2),
    j4: jointParam(3),
    j5: jointParam(4),
    j6: jointParam(5),
    tool: toolParam('welder'),
    // 플랜지에서 TCP 까지(플랜지 법선 방향). 0 이면 TCP = 플랜지 — 데이터셋의 기록이 그렇다.
    toolLength: {
      kind: 'number',
      labelKey: 'toolLength',
      default: 0,
      min: 0,
      max: 0.5,
      step: 0.005,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const presetId = isRobotPresetId(params.model) ? params.model : 'rb10-1300';
    const preset = ROBOT_PRESETS[presetId];
    const q = [1, 2, 3, 4, 5, 6].map((index, i) =>
      num(params[`j${index}`], JOINT_DEFAULTS[i])
    );
    const tool = pick(params.tool, TOOL_OPTIONS, 'welder');
    const toolLength = num(params.toolLength, 0);
    const {links} = preset;

    const raw = forwardFrames(preset.chain, q);
    // 위치만 옮긴다. 방향은 로봇 틀에서 구해 그때그때 옮긴다.
    const positions = raw.map(frame => toYUp(frame.p));
    const joints = preset.chain.joints;

    const mesh = new MeshBuilder();

    // 베이스 원반과 마운트. 협동로봇은 작은 원반 마운트에 앉는다.
    const plateH = 0.02;
    mesh.material('frame');
    mesh.cylinder(links.baseRadius * 1.3, links.baseRadius * 1.4, plateH, {
      at: [0, plateH / 2, 0],
      segments: 20,
    });

    // 관절마다: 축을 따라 놓인 하우징 + 다음 관절까지의 링크 튜브.
    // 다음 원점(로컬)을 축 성분과 수직 성분으로 나눈다 — URDF 원점이 축과 나란히
    // 비켜 있으면 하우징이 그 길이를 품고, 수직 성분만 튜브가 잇는다.
    for (let i = 0; i < joints.length; i++) {
      const origin = positions[i];
      const next = positions[i + 1];
      // 축 방향은 로봇 틀(Z-up)에서 구해 Y-up 으로 옮긴다 — 옮긴 회전 행렬의 열은
      // 사상된 축이 아니라 사상된 "다른" 축을 가리킨다.
      const axisUnit: P3 =
        joints[i].axis === 'x'
          ? [1, 0, 0]
          : joints[i].axis === 'y'
            ? [0, 1, 0]
            : [0, 0, 1];
      const axisDir = toYUp(mat3Apply(raw[i].r, axisUnit));
      const offset = sub(next, origin);
      const along = dot(offset, axisDir);
      const perpendicular = sub(offset, scale(axisDir, along));
      const perpLength = Math.hypot(
        perpendicular[0],
        perpendicular[1],
        perpendicular[2]
      );

      const housingRadius =
        i === 0 ? links.baseRadius : i < 3 ? links.shoulderRadius : links.wristRadius;
      const housingLength = Math.max(Math.abs(along), housingRadius * 1.6);
      mesh.material('metal');
      mesh.cylinder(housingRadius, housingRadius, housingLength, {
        at: add(origin, scale(axisDir, along / 2)),
        rotation: rotationAlong(axisDir),
        segments: 18,
      });
      // 마디 링 — 협동로봇 특유의 관절 표시.
      mesh.cylinder(housingRadius * 1.06, housingRadius * 1.06, 0.015, {
        at: add(origin, scale(axisDir, along)),
        rotation: rotationAlong(axisDir),
        segments: 18,
        material: 'accent',
      });

      if (perpLength > 1e-4) {
        const from = add(origin, scale(axisDir, along));
        const linkRadius =
          i === 0
            ? links.baseRadius * 0.9
            : i === 1
              ? links.upperArmWidth / 2
              : i === 2
                ? links.foreArmWidth / 2
                : links.wristRadius * 0.8;
        mesh.material('frame');
        mesh.cylinder(linkRadius, linkRadius, perpLength, {
          at: add(from, scale(perpendicular, 0.5)),
          rotation: rotationAlong(perpendicular),
          segments: 16,
          caps: false,
        });
      }
    }

    // 플랜지 — 마지막 관절 틀에서 플랜지로 가는 방향이 도구의 전방이다.
    const flange = positions[positions.length - 1];
    const forward = normalize(sub(flange, positions[joints.length - 1]));
    const lateral = normalize(toYUp(mat3Apply(raw[raw.length - 1].r, [1, 0, 0])));
    mesh.material('metal');
    mesh.cylinder(links.flangeRadius, links.flangeRadius, 0.012, {
      at: flange,
      rotation: rotationAlong(forward),
      segments: 18,
    });

    appendEndEffector(mesh, tool, {
      at: flange,
      forward,
      lateral,
      rotation: eulerOf({x: lateral, y: forward, z: cross(lateral, forward)}),
      scale: 0.8,
    });

    // TCP 앵커 — 플랜지에서 `toolLength` 만큼 전방. 체인·도구 계산과 같은 값이다.
    const flangeLocalForward = mat3Apply(
      [
        raw[raw.length - 1].r[0],
        raw[raw.length - 1].r[3],
        raw[raw.length - 1].r[6],
        raw[raw.length - 1].r[1],
        raw[raw.length - 1].r[4],
        raw[raw.length - 1].r[7],
        raw[raw.length - 1].r[2],
        raw[raw.length - 1].r[5],
        raw[raw.length - 1].r[8],
      ],
      sub(raw[raw.length - 1].p, raw[joints.length - 1].p)
    );
    const toolSpec =
      toolLength > 0
        ? toolWithLength(preset.tool, toolLength, normalize(flangeLocalForward))
        : preset.tool;
    const tcpLocal = mat3Apply(raw[raw.length - 1].r, toolSpec.offset);
    const tcp = toYUp(add(raw[raw.length - 1].p, tcpLocal));
    mesh.anchor('tcp', tcp, forward);

    return mesh.finish();
  },
};

export default cobotKinematic;
