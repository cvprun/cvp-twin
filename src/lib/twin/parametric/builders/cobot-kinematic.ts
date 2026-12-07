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
 * 외형은 `cobot-arm` 과 같은 말씨다 — 모서리를 둥글린 `housing` 관절 모듈 · 양끝이
 * 벌어진 튜브 링크 · 관절마다 accent 띠. 치수(`links`)만 프리셋을 따른다.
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

    /** `centre` 에서 `axis` 를 따라 길이 `length` 인, 양끝을 둥글린 관절 모듈. */
    const jointModule = (
      centre: P3,
      axis: P3,
      radius: number,
      length: number
    ): void => {
      const h = length / 2;
      const f = Math.min(radius * 0.22, h * 0.5);
      mesh.lathe(
        [
          [0, -h],
          [radius - f, -h],
          [radius, -h + f],
          [radius, h - f],
          [radius - f, h],
          [0, h],
        ],
        {
          at: centre,
          rotation: rotationAlong(axis),
          segments: 20,
          crease: 50,
          material: 'housing',
        }
      );
    };
    /** 관절 모듈에 두르는 accent 띠. 뚜껑은 모듈 안에 묻히므로 옆면만 그린다. */
    const band = (at: P3, axis: P3, radius: number): void => {
      mesh.cylinder(radius, radius, 0.014, {
        at,
        rotation: rotationAlong(axis),
        segments: 20,
        caps: false,
        material: 'accent',
      });
    };

    // 베이스 원반과 마운트. 협동로봇은 작은 원반 마운트에 앉는다 — 볼트 넷과 상태 LED 띠.
    const plateH = 0.02;
    mesh.material('steel');
    mesh.lathe(
      [
        [links.baseRadius * 1.4, 0],
        [links.baseRadius * 1.4, plateH * 0.4],
        [links.baseRadius * 1.3, plateH],
        [0, plateH],
      ],
      {segments: 24, crease: 30}
    );
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      mesh.cylinder(0.008, 0.008, 0.008, {
        at: [
          Math.cos(a) * links.baseRadius * 1.17,
          plateH + 0.004,
          Math.sin(a) * links.baseRadius * 1.17,
        ],
        segments: 6,
      });
    }
    mesh.cylinder(links.baseRadius * 1.015, links.baseRadius * 1.015, 0.008, {
      at: [0, plateH + 0.035, 0],
      segments: 24,
      caps: false,
      material: 'led',
    });

    // 관절마다: 축을 따라 놓인 하우징 + 다음 관절까지의 링크 튜브.
    // 다음 원점(로컬)을 축 성분과 수직 성분으로 나눈다 — URDF 원점이 축과 나란히
    // 비켜 있으면 하우징이 그 길이를 품고, 수직 성분만 튜브가 잇는다.
    const housingRadiusOf = (i: number): number =>
      i === 0 ? links.baseRadius : i < 3 ? links.shoulderRadius : links.wristRadius;
    const linkRadiusOf = (i: number): number =>
      i === 0
        ? links.baseRadius * 0.9
        : i === 1
          ? links.upperArmWidth / 2
          : i === 2
            ? links.foreArmWidth / 2
            : links.wristRadius * 0.8;
    const segments = joints.map((joint, i) => {
      // 축 방향은 로봇 틀(Z-up)에서 구해 Y-up 으로 옮긴다 — 옮긴 회전 행렬의 열은
      // 사상된 축이 아니라 사상된 "다른" 축을 가리킨다.
      const axisUnit: P3 =
        joint.axis === 'x' ? [1, 0, 0] : joint.axis === 'y' ? [0, 1, 0] : [0, 0, 1];
      const axisDir = toYUp(mat3Apply(raw[i].r, axisUnit));
      const offset = sub(positions[i + 1], positions[i]);
      const along = dot(offset, axisDir);
      const perpendicular = sub(offset, scale(axisDir, along));
      const perpLength = Math.hypot(
        perpendicular[0],
        perpendicular[1],
        perpendicular[2]
      );
      return {axisDir, along, perpendicular, perpLength};
    });
    // 튜브는 하우징 축 위의 한 점에 꽂힌다. 하우징이 그 점에서 끝나면 튜브의 절반이
    // 끝면 밖으로 삐져 속 빈 단면이 보이므로, 튜브가 꽂히는 쪽 끝을 튜브 반지름만큼 늘린다.
    const tubePad = (i: number): number =>
      i >= 0 && segments[i].perpLength > 1e-4
        ? Math.min(linkRadiusOf(i) * 1.15, housingRadiusOf(i) * 0.97) + 0.004
        : 0;

    for (let i = 0; i < joints.length; i++) {
      const origin = positions[i];
      const {axisDir, along, perpendicular, perpLength} = segments[i];
      const housingRadius = housingRadiusOf(i);
      const sign = along >= 0 ? 1 : -1;
      const t0 = -sign * tubePad(i - 1);
      const t1 = along + sign * tubePad(i);
      const housingLength = Math.max(Math.abs(t1 - t0), housingRadius * 1.6);
      const centre = add(origin, scale(axisDir, (t0 + t1) / 2));
      jointModule(centre, axisDir, housingRadius, housingLength);
      // 마디 띠 — 협동로봇 특유의 관절 표시. 하우징 양끝에서 둥근 모서리 안쪽에 둔다.
      const inset =
        housingLength / 2 - Math.min(housingRadius * 0.4, housingLength * 0.2);
      for (const side of i === 0 ? [1] : [1, -1]) {
        band(add(centre, scale(axisDir, inset * side)), axisDir, housingRadius * 1.02);
      }

      if (perpLength > 1e-4) {
        const from = add(origin, scale(axisDir, along));
        const linkRadius = linkRadiusOf(i);
        // 양끝이 나팔처럼 벌어져 하우징에 물린다. 벌어진 끝은 하우징 반지름 안에
        // 머물러야 옆구리로 삐져나오지 않는다.
        const rFrom = Math.min(linkRadius * 1.15, housingRadius * 0.97);
        const rTo = Math.min(
          linkRadius * 1.15,
          housingRadiusOf(Math.min(i + 1, joints.length - 1)) * 0.97
        );
        const flare = Math.min(linkRadius * 1.4, perpLength * 0.3);
        const h = perpLength / 2;
        mesh.lathe(
          [
            [rFrom, -h],
            [linkRadius, -h + flare],
            [linkRadius, h - flare],
            [rTo, h],
          ],
          {
            at: add(from, scale(perpendicular, 0.5)),
            rotation: rotationAlong(perpendicular),
            segments: 20,
            crease: 50,
            material: 'housing',
          }
        );
      }
    }

    // 플랜지 — 마지막 관절 틀에서 플랜지로 가는 방향이 도구의 전방이다. 원판의 앞면이
    // 정확히 플랜지 면에 와야 도구 어댑터와 같은 평면에 겹치지 않는다.
    const flange = positions[positions.length - 1];
    const forward = normalize(sub(flange, positions[joints.length - 1]));
    const lateral = normalize(toYUp(mat3Apply(raw[raw.length - 1].r, [1, 0, 0])));
    mesh.material('metal');
    mesh.cylinder(links.flangeRadius, links.flangeRadius, 0.012, {
      at: add(flange, scale(forward, -0.006)),
      rotation: rotationAlong(forward),
      segments: 20,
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
