import {MeshBuilder, between} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  basisOf,
  clampBendToFloor,
  eulerOf,
  pitchBasis,
  planeDir,
  planeLateral,
  rollBasis,
  step,
  type P3,
} from '@/lib/twin/parametric/builders/arm-chain';
import {
  TOOL_OPTIONS,
  appendEndEffector,
  toolParam,
  toolSpan,
} from '@/lib/twin/parametric/builders/end-effector';
import {num, pick} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 6축 협동로봇(cobot).
 *
 * 운동학은 robot-arm 과 같은 체인(j1 선회 · j2 어깨 · j3 팔꿈치 · j4 전완 롤 ·
 * j5 손목 굽힘 · j6 플랜지 롤)이지만 실루엣이 다르다 — 협동로봇의 정체성은
 * 사람 옆에서 도는 매끈한 원통 모듈이라, 상자 링크·요크·카운터웨이트 대신
 * 모서리를 둥글린 관절 모듈(`housing` 밝은 회색) + 끝이 벌어진 튜브 링크 + 관절마다
 * 두르는 accent 띠로 그린다. 끼임 위험이 없게 모든 모서리가 둥근 것이 실물의
 * 설계 원칙이라, 날 선 상자는 공구 쪽에만 남는다. 안전 펜스가 필요 없는 설비라
 * 바닥 안전 링도 없다.
 */
const cobotArm: ParametricBuilder = {
  id: 'cobot-arm',
  nameKey: 'cobotArm',
  category: 'robot',
  tags: ['robot', 'cobot', 'collaborative', '6axis', 'arm'],
  anim: [
    {name: 'j1', kind: 'joint'},
    {name: 'j2', kind: 'joint'},
    {name: 'j3', kind: 'joint'},
    {name: 'j4', kind: 'joint'},
    {name: 'j5', kind: 'joint'},
    {name: 'j6', kind: 'joint'},
  ],
  params: {
    reach: {
      kind: 'number',
      labelKey: 'reach',
      default: 0.9,
      min: 0.4,
      max: 1.8,
      step: 0.05,
      unit: 'm',
    },
    j1: {
      kind: 'number',
      labelKey: 'j1',
      default: 0,
      min: -180,
      max: 180,
      step: 1,
      unit: 'deg',
    },
    j2: {
      kind: 'number',
      labelKey: 'j2',
      default: -40,
      min: -90,
      max: 90,
      step: 1,
      unit: 'deg',
    },
    j3: {
      kind: 'number',
      labelKey: 'j3',
      default: 80,
      min: -160,
      max: 160,
      step: 1,
      unit: 'deg',
    },
    j4: {
      kind: 'number',
      labelKey: 'j4',
      default: 0,
      min: -180,
      max: 180,
      step: 1,
      unit: 'deg',
    },
    j5: {
      kind: 'number',
      labelKey: 'j5',
      default: -40,
      min: -120,
      max: 120,
      step: 1,
      unit: 'deg',
    },
    j6: {
      kind: 'number',
      labelKey: 'j6',
      default: 0,
      min: -180,
      max: 180,
      step: 1,
      unit: 'deg',
    },
    tool: toolParam('gripper'),
  },
  build(params: ParamValues) {
    const reach = num(params.reach, 0.9);
    const j1 = num(params.j1, 0) * RAD;
    const j2 = num(params.j2, -40) * RAD;
    const j3 = num(params.j3, 80) * RAD;
    const j4 = num(params.j4, 0) * RAD;
    const j5 = num(params.j5, -40) * RAD;
    const j6 = num(params.j6, 0) * RAD;
    const tool = pick(params.tool, TOOL_OPTIONS, 'gripper');

    // 어깨 축부터 완전히 편 도달 거리가 정확히 reach 다. 협동로봇은 어깨
    // 오프셋 없이 관절이 일렬이라 세 링크가 전부를 나눈다.
    const upperArm = 0.45 * reach;
    const foreArm = 0.4 * reach;
    const wristLen = 0.15 * reach;

    const plateH = 0.02;
    const baseH = 0.1 * reach;
    const jointR = 0.065 * reach;
    const linkR = 0.045 * reach;
    const shoulderY = plateH + baseH + jointR;

    const dir = (angle: number): P3 => planeDir(j1, angle);
    const lateral = planeLateral(j1);
    const linkYaw = j1 + Math.PI / 2;

    // 컨트롤러 관례상 J2 는 음수가 전방 기울기다(robot-arm 과 동일).
    const a2 = -j2;

    // 바닥 리밋 1단 — 손목 중심을 관절 모듈 반지름만큼 바닥 위로.
    const elbowY = shoulderY + Math.cos(a2) * upperArm;
    const wristReach = foreArm + wristLen * 0.5;
    const clearance = 0.03 + 0.09 * reach;
    const floorLimit = Math.acos(
      Math.max(-1, Math.min(1, (clearance - elbowY) / wristReach))
    );
    const folded = Math.atan2(Math.sin(a2 + j3), Math.cos(a2 + j3));
    const a3 = Math.max(-floorLimit, Math.min(floorLimit, folded));

    const armDir = dir(a2);
    const foreDir = dir(a3);
    const shoulder: P3 = [0, shoulderY, 0];
    const elbow = step(shoulder, armDir, upperArm);
    const wrist = step(elbow, foreDir, foreArm);
    const wristCentre = step(wrist, foreDir, wristLen * 0.5);

    const rolled = rollBasis(basisOf({y: linkYaw, x: a3}), j4);
    // 바닥 리밋 2단 — 도구 끝. 반경 여유는 robot-arm 과 같은 근거(0.1·reach).
    const a5 = clampBendToFloor({
      tilt: a3,
      roll: j4,
      bend: j5,
      anchorY: wristCentre[1],
      span: wristLen * 0.5 + toolSpan(tool, reach),
      floor: 0.03 + 0.1 * reach,
    });
    const bent = pitchBasis(rolled, a5);
    const toolBasis = rollBasis(bent, j6);
    const toolDir = bent.y;
    const flange = step(wristCentre, toolDir, wristLen * 0.5);

    const mesh = new MeshBuilder();

    /**
     * 관절 모듈 — `from → to` 축을 따라 놓인, 양끝을 둥글린 원통. 회전체 하나로 그려
     * 끝면 모서리에 빛이 둥글게 번진다(원통 + 뚜껑으로는 날이 선다).
     */
    const joint = (from: P3, to: P3, radius: number): void => {
      const placed = between(from, to);
      if (!placed) {
        return;
      }
      const h = placed.length / 2;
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
          at: placed.at,
          rotation: placed.rotation,
          segments: 18,
          crease: 50,
          material: 'housing',
        }
      );
    };
    /** 관절 모듈에 두르는 accent 띠. 모듈보다 살짝 커서 이음매로 읽힌다. */
    const band = (at: P3, axis: P3, radius: number, width = 0.014 * reach): void => {
      mesh.cylinderBetween(
        step(at, axis, -width / 2),
        step(at, axis, width / 2),
        radius,
        // 뚜껑은 모듈 안에 묻히므로 옆면만 그린다.
        {segments: 20, caps: false, material: 'accent'}
      );
    };
    /**
     * 링크 튜브 — 양끝이 나팔처럼 벌어져 관절 모듈에 물린다. 곧은 원통만 꽂으면
     * 튜브가 모듈에 꽂힌 막대로 읽혀 협동로봇의 매끈한 인상이 사라진다.
     */
    const tube = (from: P3, to: P3, radius: number): void => {
      const placed = between(from, to);
      if (!placed) {
        return;
      }
      const h = placed.length / 2;
      const flare = Math.min(0.07 * reach, h * 0.45);
      mesh.lathe(
        [
          [radius * 1.3, -h],
          [radius, -h + flare],
          [radius, h - flare],
          [radius * 1.3, h],
        ],
        {
          at: placed.at,
          rotation: placed.rotation,
          segments: 18,
          crease: 50,
          material: 'housing',
        }
      );
    };

    // 베이스 — 협동로봇은 앵커 볼트 대신 작은 원반 마운트에 앉는다(이동식
    // 설치가 이 기계의 존재 이유다). 볼트 넷 · 상태 LED 띠 · accent 띠.
    mesh.material('steel');
    mesh.lathe(
      [
        [0.115 * reach, 0],
        [0.115 * reach, plateH * 0.4],
        [0.105 * reach, plateH],
        [0, plateH],
      ],
      {segments: 20, crease: 30}
    );
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      mesh.cylinder(0.009 * reach, 0.009 * reach, 0.008 * reach, {
        at: [
          Math.cos(a) * 0.094 * reach,
          plateH + 0.004 * reach,
          Math.sin(a) * 0.094 * reach,
        ],
        segments: 6,
      });
    }
    const colTop = plateH + baseH;
    mesh.lathe(
      [
        [0.08 * reach, plateH],
        [0.08 * reach, plateH + baseH * 0.12],
        [0.075 * reach, plateH + baseH * 0.2],
        [0.075 * reach, colTop - 0.012 * reach],
        [0.068 * reach, colTop],
        [0, colTop],
      ],
      {segments: 20, crease: 50, material: 'housing'}
    );
    mesh.cylinder(0.0765 * reach, 0.0765 * reach, 0.008 * reach, {
      at: [0, plateH + baseH * 0.32, 0],
      segments: 20,
      caps: false,
      material: 'led',
    });
    band([0, plateH + baseH * 0.72, 0], [0, 1, 0], 0.077 * reach);

    // 어깨 모듈 — 관절 축(좌우)에 꽂히는 둥근 원통과 양끝 띠.
    const shoulderHalf = 0.08 * reach;
    joint(
      step(shoulder, lateral, -shoulderHalf),
      step(shoulder, lateral, shoulderHalf),
      jointR
    );
    for (const side of [1, -1]) {
      band(step(shoulder, lateral, 0.056 * reach * side), lateral, jointR * 1.02);
    }

    // 상완 튜브. 관절 모듈 안으로 파고들도록 잘라, 굽혔을 때 튜브 끝이 허공에 뜨지 않는다.
    tube(
      step(shoulder, armDir, jointR * 0.55),
      step(elbow, armDir, -jointR * 0.5),
      linkR
    );

    // 팔꿈치 모듈. 기본 자세에서 에셋 높이를 정하는 파트라 반지름을 지킨다.
    const elbowR = jointR * 0.9;
    joint(
      step(elbow, lateral, -0.065 * reach),
      step(elbow, lateral, 0.065 * reach),
      elbowR
    );
    for (const side of [1, -1]) {
      band(step(elbow, lateral, 0.044 * reach * side), lateral, elbowR * 1.02);
    }

    // 전완 튜브 — 상완보다 가늘어야 팔이 어느 쪽으로 뻗었는지 실루엣으로 읽힌다.
    tube(
      step(elbow, foreDir, elbowR * 0.55),
      step(wristCentre, foreDir, -0.085 * reach),
      linkR * 0.85
    );

    // 손목 3모듈: 롤(전완 축) → 굽힘 너클(롤을 따라 도는 축) → 플랜지(도구 축).
    joint(
      step(wristCentre, foreDir, -0.095 * reach),
      step(wristCentre, foreDir, 0.01 * reach),
      0.05 * reach
    );
    band(step(wristCentre, foreDir, -0.07 * reach), foreDir, 0.051 * reach);
    joint(
      step(wristCentre, rolled.x, -0.055 * reach),
      step(wristCentre, rolled.x, 0.055 * reach),
      0.045 * reach
    );
    for (const side of [1, -1]) {
      band(step(wristCentre, rolled.x, 0.036 * reach * side), rolled.x, 0.046 * reach);
    }
    joint(wristCentre, step(flange, toolDir, -0.012 * reach), 0.038 * reach);
    // 공구 플랜지 위 상태 LED — 협동로봇은 손목에서 상태를 알린다(사람이 보는 곳).
    mesh.cylinderBetween(
      step(flange, toolDir, -0.036 * reach),
      step(flange, toolDir, -0.03 * reach),
      0.0385 * reach,
      {segments: 20, material: 'led'}
    );
    mesh.cylinderBetween(step(flange, toolDir, -0.012 * reach), flange, 0.042 * reach, {
      segments: 20,
      material: 'metal',
    });

    appendEndEffector(mesh, tool, {
      at: flange,
      forward: toolDir,
      lateral: toolBasis.x,
      rotation: eulerOf(toolBasis),
      scale: reach,
    });

    return mesh.finish();
  },
};

export default cobotArm;
