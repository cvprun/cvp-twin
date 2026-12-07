import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {eulerOf, mid, step, type P3} from '@/lib/twin/parametric/builders/arm-chain';
import {
  TOOL_OPTIONS,
  appendEndEffector,
  toolParam,
} from '@/lib/twin/parametric/builders/end-effector';
import {num, pick} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * SCARA(수평 다관절) 로봇.
 *
 * 관절이 전부 수직 축이라 팔은 언제나 수평면 안에서만 돈다 — 픽앤플레이스가
 * 빠른 이유이자 이 실루엣의 정체성이다. 승강은 팔이 아니라 팔 끝의 Z 퀼
 * (미끄럼 축)이 맡고, 그래서 승강 채널은 관절각이 아니라 0..1 행정(`lift`)이다.
 * 퀼 행정의 하한이 기둥 높이에 묶여 있어 도구가 바닥에 닿을 수 없는 구조라,
 * 로봇팔들의 바닥 리밋 클램프가 여기에는 없다.
 */
const scaraArm: ParametricBuilder = {
  id: 'scara-arm',
  nameKey: 'scaraArm',
  category: 'robot',
  tags: ['robot', 'scara', 'pick-and-place', '4axis', 'arm'],
  anim: [
    {name: 'j1', kind: 'joint'},
    {name: 'j2', kind: 'joint'},
    {name: 'z', kind: 'lift'},
    {name: 'wrist', kind: 'joint'},
  ],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.55,
      min: 0.3,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    link1: {
      kind: 'number',
      labelKey: 'link1',
      default: 0.35,
      min: 0.15,
      max: 0.9,
      step: 0.05,
      unit: 'm',
    },
    link2: {
      kind: 'number',
      labelKey: 'link2',
      default: 0.3,
      min: 0.15,
      max: 0.9,
      step: 0.05,
      unit: 'm',
    },
    j1: {
      kind: 'number',
      labelKey: 'j1',
      default: 20,
      min: -140,
      max: 140,
      step: 1,
      unit: 'deg',
    },
    j2: {
      kind: 'number',
      labelKey: 'j2',
      default: 35,
      min: -150,
      max: 150,
      step: 1,
      unit: 'deg',
    },
    z: {
      kind: 'number',
      labelKey: 'z',
      default: 0.25,
      min: 0,
      max: 1,
      step: 0.01,
    },
    wrist: {
      kind: 'number',
      labelKey: 'wrist',
      default: 0,
      min: -180,
      max: 180,
      step: 1,
      unit: 'deg',
    },
    tool: toolParam('gripper'),
  },
  build(params: ParamValues) {
    const height = num(params.height, 0.55);
    const link1 = num(params.link1, 0.35);
    const link2 = num(params.link2, 0.3);
    const theta1 = num(params.j1, 20) * RAD;
    const theta2 = theta1 + num(params.j2, 35) * RAD;
    const z = Math.min(1, Math.max(0, num(params.z, 0.25)));
    const wristAngle = theta2 + num(params.wrist, 0) * RAD;
    const tool = pick(params.tool, TOOL_OPTIONS, 'gripper');

    const h = height;
    /** 수평면 방향. 관절이 전부 수직 축이라 이것 하나로 충분하다. */
    const horiz = (yaw: number): P3 => [Math.cos(yaw), 0, -Math.sin(yaw)];

    const plateH = 0.03;
    const armH = 0.09 * h;
    // 링크 1 이 기둥 위, 링크 2 가 그 아래를 지나는 2층 배치 — SCARA 실루엣의
    // 핵심이라 두 팔의 높이가 겹치면 다른 로봇으로 읽힌다.
    const y1 = h + 0.05 * h;
    const y2 = y1 - 0.1 * h;

    const shoulder: P3 = [0, y1, 0];
    const elbow = step(shoulder, horiz(theta1), link1);
    const wristTop: P3 = [
      elbow[0] + horiz(theta2)[0] * link2,
      y2,
      elbow[2] + horiz(theta2)[2] * link2,
    ];

    // Z 퀼. 행정 상한이 기둥 높이에 비례해, 링크 길이와 무관하게 도구가 바닥에
    // 닿을 수 없다(z=1 에서도 바닥 위 0.5·height).
    const quillLen = 0.6 * h;
    const strokeLen = 0.3 * h;
    const quillBottom = y2 - 0.15 * h - z * strokeLen;

    const mesh = new MeshBuilder();

    // 베이스와 기둥.
    mesh.material('frame');
    mesh.cylinder(0.13 * h, 0.15 * h, plateH, {at: [0, plateH / 2, 0], segments: 18});
    mesh.cylinder(0.075 * h, 0.085 * h, h - plateH, {
      at: [0, plateH + (h - plateH) / 2, 0],
      segments: 16,
      caps: false,
    });

    // 어깨 하우징(J1 구동부) — 기둥 꼭대기에서 링크 1 뿌리를 감싼다.
    mesh.material('metal');
    mesh.cylinder(0.1 * h, 0.11 * h, 0.14 * h, {
      at: [0, y1, 0],
      segments: 16,
    });

    // 링크 1.
    mesh.material('accent');
    mesh.box(link1, armH, 0.14 * h, {
      at: mid(shoulder, [elbow[0], y1, elbow[2]]),
      rotation: {y: theta1},
    });

    // 팔꿈치 하우징(J2) — 링크 1 층에서 링크 2 층까지 내려온다.
    mesh.material('metal');
    mesh.cylinder(0.075 * h, 0.08 * h, 0.18 * h, {
      at: [elbow[0], (y1 + y2) / 2, elbow[2]],
      segments: 16,
    });

    // 링크 2 — 한 층 아래, 더 가늘게.
    mesh.material('accent');
    mesh.box(link2, armH * 0.85, 0.11 * h, {
      at: [(elbow[0] + wristTop[0]) / 2, y2, (elbow[2] + wristTop[2]) / 2],
      rotation: {y: theta2},
    });

    // 퀼 하우징(볼스크류 구동부)과 퀼 축. 축이 하우징 위로 삐져나오는 것이
    // SCARA 의 두 번째 정체성이다 — 내려간 만큼 위가 줄어드는 것이 보여야
    // 행정이 읽힌다.
    mesh.material('metal');
    mesh.cylinder(0.05 * h, 0.055 * h, 0.14 * h, {
      at: [wristTop[0], y2, wristTop[2]],
      segments: 16,
    });
    mesh.cylinder(0.026 * h, 0.026 * h, quillLen, {
      at: [wristTop[0], quillBottom + quillLen / 2, wristTop[2]],
      segments: 12,
    });
    // 손목 허브 — 여기서부터 wrist 회전을 따라 돈다.
    mesh.cylinder(0.04 * h, 0.045 * h, 0.035 * h, {
      at: [wristTop[0], quillBottom + 0.0175 * h, wristTop[2]],
      segments: 14,
    });

    // 도구는 아래를 향한다. lateral 이 wrist 회전을 따라 돌아, 그리퍼 손가락
    // 방향으로 4축 회전이 화면에 드러난다.
    const lat = horiz(wristAngle);
    appendEndEffector(mesh, tool, {
      at: [wristTop[0], quillBottom, wristTop[2]],
      forward: [0, -1, 0],
      lateral: lat,
      rotation: eulerOf({
        x: lat,
        y: [0, -1, 0],
        z: [-Math.sin(wristAngle), 0, -Math.cos(wristAngle)],
      }),
      scale: 0.5 * h,
    });

    return mesh.finish();
  },
};

export default scaraArm;
