import {MeshBuilder, type Rotation} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  basisOf,
  clampBendToFloor,
  eulerOf,
  mid,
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
 * 튜브 링크와 둥근 관절 모듈 + 관절마다 accent 링으로 그린다. 안전 펜스가
 * 필요 없는 설비라 바닥 안전 링도 없다.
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
    const axle: Rotation = {x: Math.PI / 2, y: j1};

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

    const neg = (v: P3): P3 => [-v[0], -v[1], -v[2]];
    const knuckleEuler = eulerOf({x: rolled.y, y: rolled.x, z: neg(rolled.z)});

    const mesh = new MeshBuilder();

    // 관절마다 두르는 accent 링. 협동로봇 특유의 "마디" 를 만드는 파트라 전부
    // 여기서 나온다.
    const ring = (at: P3, rotation: Rotation, radius: number): void => {
      mesh.cylinder(radius, radius, 0.02 * reach, {
        at,
        rotation,
        segments: 16,
        material: 'accent',
      });
    };

    // 베이스 — 협동로봇은 앵커 볼트 대신 작은 원반 마운트에 앉는다(이동식
    // 설치가 이 기계의 존재 이유다).
    mesh.material('frame');
    mesh.cylinder(0.105 * reach, 0.115 * reach, plateH, {
      at: [0, plateH / 2, 0],
      segments: 18,
    });
    mesh.material('metal');
    mesh.cylinder(0.075 * reach, 0.085 * reach, baseH, {
      at: [0, plateH + baseH / 2, 0],
      segments: 16,
      caps: false,
    });
    ring([0, plateH + baseH * 0.9, 0], {}, 0.078 * reach);

    // 어깨 모듈 — 관절 축(좌우)에 꽂히는 원통과 양끝 링.
    mesh.material('metal');
    mesh.cylinder(jointR, jointR, 0.16 * reach, {
      at: shoulder,
      rotation: axle,
      segments: 16,
    });
    for (const side of [1, -1]) {
      ring(step(shoulder, lateral, 0.065 * reach * side), axle, jointR * 1.05);
    }

    // 상완 튜브. 링크가 관절 모듈 안으로 파고들도록 짧게 잘라, 굽혔을 때 튜브
    // 끝이 허공에 뜨지 않는다.
    mesh.material('frame');
    mesh.cylinder(linkR, linkR, upperArm * 0.8, {
      at: mid(shoulder, elbow),
      rotation: {y: linkYaw, x: a2},
      segments: 14,
      caps: false,
    });

    // 팔꿈치 모듈.
    mesh.material('metal');
    mesh.cylinder(jointR * 0.9, jointR * 0.9, 0.13 * reach, {
      at: elbow,
      rotation: axle,
      segments: 16,
    });
    for (const side of [1, -1]) {
      ring(step(elbow, lateral, 0.05 * reach * side), axle, jointR * 0.95);
    }

    // 전완 튜브 — 상완보다 가늘어야 팔이 어느 쪽으로 뻗었는지 실루엣으로 읽힌다.
    mesh.material('frame');
    mesh.cylinder(linkR * 0.85, linkR * 0.85, foreArm * 0.75, {
      at: mid(elbow, wrist),
      rotation: {y: linkYaw, x: a3},
      segments: 14,
      caps: false,
    });

    // 손목 3모듈: 롤(전완 축) → 굽힘 너클(롤을 따라 도는 축) → 플랜지(도구 축).
    mesh.material('metal');
    mesh.cylinder(0.05 * reach, 0.05 * reach, 0.09 * reach, {
      at: step(wristCentre, foreDir, -0.045 * reach),
      rotation: {y: linkYaw, x: a3},
      segments: 14,
    });
    ring(
      step(wristCentre, foreDir, -0.085 * reach),
      {y: linkYaw, x: a3},
      0.052 * reach
    );
    mesh.material('metal');
    mesh.cylinder(0.045 * reach, 0.045 * reach, 0.11 * reach, {
      at: wristCentre,
      rotation: knuckleEuler,
      segments: 14,
    });
    for (const side of [1, -1]) {
      ring(
        step(wristCentre, rolled.x, 0.04 * reach * side),
        knuckleEuler,
        0.048 * reach
      );
    }
    mesh.material('metal');
    mesh.cylinder(0.035 * reach, 0.04 * reach, wristLen * 0.5, {
      at: mid(wristCentre, flange),
      rotation: eulerOf(bent),
      segments: 12,
    });
    ring(step(flange, toolDir, -0.028 * reach), eulerOf(bent), 0.042 * reach);
    mesh.material('metal');
    mesh.cylinder(0.045 * reach, 0.045 * reach, 0.018 * reach, {
      at: flange,
      rotation: eulerOf(bent),
      segments: 14,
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
