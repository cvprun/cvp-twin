import {MeshBuilder, type Rotation} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  eulerOf,
  mid,
  planeDir,
  planeNormal,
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
 * 4축 팔레타이저 로봇.
 *
 * 평행 링크 구조가 정체성이다 — 어깨·팔꿈치가 어떻게 꺾여도 손목 플레이트는
 * 항상 수평을 유지하고, 도구는 언제나 아래를 본다(상자를 기울여 들 수는 없다).
 * 그래서 6축 팔들의 2단 굽힘 클램프가 필요 없고, 바닥 리밋은 "손목이 도구
 * 길이만큼 바닥 위에 있을 것" 하나로 끝난다. 평행 로드 두 벌(상완 뒤·전완 위)이
 * 그 구조를 화면에 드러낸다.
 */
const palletizerArm: ParametricBuilder = {
  id: 'palletizer-arm',
  nameKey: 'palletizerArm',
  category: 'robot',
  tags: ['robot', 'palletizer', '4axis', 'heavy', 'arm'],
  anim: [
    {name: 'j1', kind: 'joint'},
    {name: 'j2', kind: 'joint'},
    {name: 'j3', kind: 'joint'},
    {name: 'wrist', kind: 'joint'},
  ],
  params: {
    reach: {
      kind: 'number',
      labelKey: 'reach',
      default: 2.4,
      min: 1.2,
      max: 4,
      step: 0.1,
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
      default: -35,
      min: -85,
      max: 85,
      step: 1,
      unit: 'deg',
    },
    j3: {
      kind: 'number',
      labelKey: 'j3',
      default: 55,
      min: -120,
      max: 120,
      step: 1,
      unit: 'deg',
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
    tool: toolParam('suction'),
  },
  build(params: ParamValues) {
    const reach = num(params.reach, 2.4);
    const j1 = num(params.j1, 0) * RAD;
    const j2 = num(params.j2, -35) * RAD;
    const j3 = num(params.j3, 55) * RAD;
    const wristYaw = num(params.wrist, 0) * RAD;
    const tool = pick(params.tool, TOOL_OPTIONS, 'suction');

    const upperArm = 0.42 * reach;
    const foreArm = 0.4 * reach;
    const shoulderOffset = 0.08 * reach;

    const plateH = 0.04;
    const pedestalH = 0.28 * reach;
    const turretH = 0.1 * reach;
    const shoulderY = plateH + pedestalH + turretH;

    // 가반하중이 큰 기계라 도구도 크다 — 팔 비율보다 도구 비율을 키운다.
    const toolScale = 0.55 * reach;
    const wristDrop = 0.1 * reach;

    const dir = (angle: number): P3 => planeDir(j1, angle);
    const normal = (angle: number): P3 => planeNormal(j1, angle);
    const linkYaw = j1 + Math.PI / 2;
    const axle: Rotation = {x: Math.PI / 2, y: j1};

    const a2 = -j2;

    // 유일한 바닥 리밋 — 도구가 항상 수직 아래를 보므로, 손목이 (드롭 + 도구
    // 길이 + 여유)만큼 바닥 위에 있으면 끝이다.
    const minWristY = 0.03 + wristDrop + toolSpan(tool, toolScale) + 0.05 * reach;
    const elbowY = shoulderY + Math.cos(a2) * upperArm;
    const floorLimit = Math.acos(
      Math.max(-1, Math.min(1, (minWristY - elbowY) / foreArm))
    );
    const folded = Math.atan2(Math.sin(a2 + j3), Math.cos(a2 + j3));
    const a3 = Math.max(-floorLimit, Math.min(floorLimit, folded));

    const armDir = dir(a2);
    const foreDir = dir(a3);
    const shoulder: P3 = [
      Math.cos(j1) * shoulderOffset,
      shoulderY,
      -Math.sin(j1) * shoulderOffset,
    ];
    const elbow = step(shoulder, armDir, upperArm);
    const wrist = step(elbow, foreDir, foreArm);

    const mesh = new MeshBuilder();

    // 바닥 플레이트 — 팔레타이저는 각진 대형 베이스가 실물이다.
    mesh.material('frame');
    mesh.box(0.55 * reach, plateH, 0.55 * reach, {at: [0, plateH / 2, 0]});
    mesh.material('metal');
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      mesh.box(0.08 * reach, 0.03, 0.08 * reach, {
        at: [sx * 0.24 * reach, plateH + 0.015, sz * 0.24 * reach],
      });
    }

    // 페데스탈(고정) + 터릿(j1 과 함께 돈다).
    mesh.material('frame');
    mesh.box(0.42 * reach, pedestalH, 0.4 * reach, {
      at: [0, plateH + pedestalH / 2, 0],
    });
    mesh.material('accent');
    mesh.cylinder(0.2 * reach, 0.24 * reach, turretH, {
      at: [0, plateH + pedestalH + turretH / 2, 0],
      segments: 18,
      caps: false,
    });

    // 어깨 축과 카운터웨이트 — 팔레트째 드는 기계라 뒤가 무겁다.
    mesh.material('metal');
    mesh.cylinder(0.1 * reach, 0.1 * reach, 0.3 * reach, {
      at: shoulder,
      rotation: axle,
      segments: 16,
    });
    mesh.box(0.24 * reach, 0.2 * reach, 0.26 * reach, {
      at: step(shoulder, armDir, -0.16 * reach),
      rotation: {y: linkYaw, x: a2},
    });

    // 상완 + 뒤쪽 평행 로드(첫 번째 평행 링크).
    mesh.material('accent');
    mesh.box(0.13 * reach, upperArm, 0.16 * reach, {
      at: mid(shoulder, elbow),
      rotation: {y: linkYaw, x: a2},
    });
    mesh.material('metal');
    mesh.cylinder(0.028 * reach, 0.028 * reach, upperArm * 0.98, {
      at: step(mid(shoulder, elbow), normal(a2), -0.11 * reach),
      rotation: {y: linkYaw, x: a2},
      segments: 10,
    });

    // 팔꿈치 축.
    mesh.cylinder(0.085 * reach, 0.085 * reach, 0.26 * reach, {
      at: elbow,
      rotation: axle,
      segments: 16,
    });

    // 전완 + 위쪽 평행 로드(두 번째 평행 링크 — 손목을 수평으로 잡아 두는 쪽).
    mesh.material('accent');
    mesh.box(0.11 * reach, foreArm, 0.13 * reach, {
      at: mid(elbow, wrist),
      rotation: {y: linkYaw, x: a3},
    });
    mesh.material('metal');
    mesh.cylinder(0.024 * reach, 0.024 * reach, foreArm * 0.9, {
      // 로드는 전완의 등쪽(−normal, 위)이다 — 굽는 쪽에 두면 깊은 자세에서
      // 손목 아래로 늘어져 도구보다 먼저 바닥에 닿는다.
      at: step(mid(elbow, wrist), normal(a3), -0.09 * reach),
      rotation: {y: linkYaw, x: a3},
      segments: 10,
    });

    // 손목 — 평행 링크 덕에 여기서부터는 자세가 각도와 무관하게 수직이다.
    mesh.cylinder(0.07 * reach, 0.07 * reach, 0.16 * reach, {
      at: wrist,
      rotation: axle,
      segments: 14,
    });
    mesh.cylinder(0.05 * reach, 0.055 * reach, wristDrop, {
      at: [wrist[0], wrist[1] - wristDrop / 2, wrist[2]],
      segments: 14,
    });
    // 손목 요(4축) 플레이트.
    mesh.material('accent');
    mesh.cylinder(0.09 * reach, 0.09 * reach, 0.025 * reach, {
      at: [wrist[0], wrist[1] - wristDrop - 0.0125 * reach, wrist[2]],
      segments: 16,
    });

    // 도구는 수직 아래. lateral 이 wrist 요를 따라 돌아 4축이 화면에 드러난다.
    const phi = j1 + wristYaw;
    const lat: P3 = [Math.cos(phi), 0, -Math.sin(phi)];
    appendEndEffector(mesh, tool, {
      at: [wrist[0], wrist[1] - wristDrop - 0.025 * reach, wrist[2]],
      forward: [0, -1, 0],
      lateral: lat,
      rotation: eulerOf({
        x: lat,
        y: [0, -1, 0],
        z: [-Math.sin(phi), 0, -Math.cos(phi)],
      }),
      scale: toolScale,
    });

    return mesh.finish();
  },
};

export default palletizerArm;
