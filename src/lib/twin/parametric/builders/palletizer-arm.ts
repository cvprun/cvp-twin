import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  eulerOf,
  mid,
  planeDir,
  planeLateral,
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
 *
 * 외형은 대형 팔레타이저의 말씨다 — 경고 노랑 주물 몸체 · 어깨 양옆의 J2·J3 모터 ·
 * 짙은 강철 카운터웨이트 · 크롬 평행 로드와 로드 아이.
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
    const lateral = planeLateral(j1);
    const forward: P3 = [Math.cos(j1), 0, -Math.sin(j1)];
    /** 관절 축(좌우)을 따라 놓인 원통. 축 위의 [a, b] 구간을 채운다. */
    const axleSpan = (
      centre: P3,
      a: number,
      b: number,
      radius: number,
      segments = 18
    ) => {
      mesh.cylinderBetween(step(centre, lateral, a), step(centre, lateral, b), radius, {
        segments,
      });
    };

    // 바닥 플레이트 — 팔레타이저는 각진 대형 베이스가 실물이다. 모서리 러그마다 앵커 볼트.
    mesh.material('steel');
    mesh.bevelBox(0.55 * reach, plateH, 0.55 * reach, {
      at: [0, plateH / 2, 0],
      bevel: plateH * 0.3,
    });
    for (const [sx, sz] of [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const) {
      const [x, z] = [sx * 0.24 * reach, sz * 0.24 * reach];
      mesh.material('steel');
      mesh.box(0.08 * reach, 0.03, 0.08 * reach, {at: [x, plateH + 0.015, z]});
      mesh.material('metal');
      mesh.cylinder(0.018 * reach, 0.018 * reach, 0.02, {
        at: [x, plateH + 0.04, z],
        segments: 6,
      });
    }

    // 페데스탈(고정 주물) — 뒤(-X) 면에 커넥터 판과 글랜드.
    mesh.material('warning');
    mesh.bevelBox(0.42 * reach, pedestalH, 0.4 * reach, {
      at: [0, plateH + pedestalH / 2, 0],
      bevel: 0.025 * reach,
    });
    mesh.material('metal');
    mesh.box(0.008 * reach, pedestalH * 0.45, 0.22 * reach, {
      at: [-0.214 * reach, plateH + pedestalH * 0.5, 0],
    });
    mesh.material('rubber');
    for (const z of [-0.05 * reach, 0.05 * reach]) {
      mesh.cylinderBetween(
        [-0.218 * reach, plateH + pedestalH * 0.45, z],
        [-0.25 * reach, plateH + pedestalH * 0.45, z],
        0.02 * reach,
        {segments: 10}
      );
    }

    // 터릿(j1 과 함께 돈다) — 선회 이음매(검은 띠) 위에 닫힌 회전체. 뚜껑 없는 원통은
    // 안쪽 면이 비쳐 깨진 껍데기처럼 보인다.
    const turretBase = plateH + pedestalH;
    mesh.material('steel');
    mesh.cylinder(0.22 * reach, 0.22 * reach, 0.012 * reach, {
      at: [0, turretBase + 0.006 * reach, 0],
      segments: 24,
      caps: false,
    });
    mesh.material('warning');
    mesh.lathe(
      [
        [0.24 * reach, turretBase + 0.012 * reach],
        [0.24 * reach, turretBase + turretH * 0.55],
        [0.2 * reach, shoulderY - 0.01 * reach],
        [0, shoulderY - 0.01 * reach],
      ],
      {segments: 20, crease: 30}
    );
    // J1 모터 — 터릿 뒤에 세로로 선다.
    const j1Motor = step([0, 0, 0], forward, -0.15 * reach);
    mesh.material('steel');
    mesh.cylinder(0.045 * reach, 0.045 * reach, 0.1 * reach, {
      at: [j1Motor[0], shoulderY + 0.04 * reach, j1Motor[2]],
      segments: 16,
    });

    // 어깨 요크 — 터릿에서 솟은 두 뺨과 그 바깥의 J2·J3 모터. 팔레타이저는 두 모터가
    // 모두 어깨 양옆에 붙는다(평행 링크가 J3 를 어깨까지 끌어온다).
    const cheekR = 0.12 * reach;
    const cheekIn = 0.085 * reach;
    const cheekOut = 0.135 * reach;
    mesh.material('warning');
    for (const side of [1, -1]) {
      axleSpan(shoulder, side * cheekIn, side * cheekOut, cheekR);
      const c = step(shoulder, lateral, ((cheekIn + cheekOut) / 2) * side);
      const boxH = shoulder[1] - (shoulderY - 0.01 * reach);
      mesh.bevelBox(cheekR * 2, boxH, cheekOut - cheekIn, {
        at: [c[0], shoulderY - 0.01 * reach + boxH / 2, c[2]],
        rotation: {y: j1},
        bevel: 0.01 * reach,
      });
      axleSpan(shoulder, side * cheekOut, side * 0.17 * reach, 0.09 * reach);
      mesh.material('steel');
      axleSpan(shoulder, side * 0.17 * reach, side * 0.235 * reach, 0.06 * reach);
      mesh.material('rubber');
      axleSpan(shoulder, side * 0.235 * reach, side * 0.25 * reach, 0.045 * reach, 14);
      mesh.material('warning');
    }
    mesh.material('metal');
    axleSpan(
      shoulder,
      -cheekOut - 0.004 * reach,
      cheekOut + 0.004 * reach,
      0.05 * reach,
      16
    );

    // 카운터웨이트 — 팔레트째 드는 기계라 뒤가 무겁다. 짙은 강철 덩어리로 칠해야
    // 팔의 일부가 아니라 추로 읽힌다.
    mesh.material('steel');
    mesh.bevelBox(0.24 * reach, 0.2 * reach, 0.16 * reach, {
      at: step(shoulder, armDir, -0.16 * reach),
      rotation: {y: linkYaw, x: a2},
      bevel: 0.02 * reach,
    });

    // 상완 + 어깨 허브.
    const upperRot = {y: linkYaw, x: a2};
    mesh.material('warning');
    mesh.bevelBox(0.13 * reach, upperArm, 0.16 * reach, {
      at: mid(shoulder, elbow),
      rotation: upperRot,
      bevel: 0.016 * reach,
    });
    axleSpan(shoulder, -0.065 * reach, 0.065 * reach, 0.1 * reach);

    /** 평행 로드 — 크롬 봉과 양끝 로드 아이(관절 축 방향 원통). */
    const rod = (from: P3, to: P3, radius: number): void => {
      mesh.cylinderBetween(from, to, radius, {segments: 12, material: 'chrome'});
      for (const end of [from, to]) {
        mesh.material('metal');
        axleSpan(end, -radius * 1.3, radius * 1.3, radius * 1.45, 12);
      }
    };
    // 뒤쪽 평행 로드(첫 번째 평행 링크).
    const rodA = step(mid(shoulder, elbow), normal(a2), -0.11 * reach);
    rod(
      step(rodA, armDir, -upperArm * 0.49),
      step(rodA, armDir, upperArm * 0.49),
      0.028 * reach
    );

    // 팔꿈치 축 — 허브와 양끝 베어링 캡.
    mesh.material('warning');
    axleSpan(elbow, -0.1 * reach, 0.1 * reach, 0.085 * reach);
    mesh.material('steel');
    axleSpan(elbow, -0.13 * reach, 0.13 * reach, 0.05 * reach, 16);

    // 전완 + 위쪽 평행 로드(두 번째 평행 링크 — 손목을 수평으로 잡아 두는 쪽).
    mesh.material('warning');
    mesh.bevelBox(0.11 * reach, foreArm, 0.13 * reach, {
      at: mid(elbow, wrist),
      rotation: {y: linkYaw, x: a3},
      bevel: 0.014 * reach,
    });
    // 로드는 전완의 등쪽(−normal, 위)이다 — 굽는 쪽에 두면 깊은 자세에서
    // 손목 아래로 늘어져 도구보다 먼저 바닥에 닿는다.
    const rodB = step(mid(elbow, wrist), normal(a3), -0.09 * reach);
    rod(
      step(rodB, foreDir, -foreArm * 0.45),
      step(rodB, foreDir, foreArm * 0.45),
      0.024 * reach
    );
    // 전완 옆구리를 따라가는 케이블.
    mesh.cylinderBetween(
      step(step(elbow, foreDir, foreArm * 0.12), lateral, -0.07 * reach),
      step(step(wrist, foreDir, -foreArm * 0.15), lateral, -0.07 * reach),
      0.016 * reach,
      {segments: 10, material: 'rubber'}
    );

    // 손목 — 평행 링크 덕에 여기서부터는 자세가 각도와 무관하게 수직이다.
    mesh.material('warning');
    axleSpan(wrist, -0.08 * reach, 0.08 * reach, 0.07 * reach);
    mesh.cylinder(0.05 * reach, 0.055 * reach, wristDrop, {
      at: [wrist[0], wrist[1] - wristDrop / 2, wrist[2]],
      segments: 20,
    });
    // 손목 요(4축) 플레이트.
    mesh.material('steel');
    mesh.cylinder(0.09 * reach, 0.09 * reach, 0.025 * reach, {
      at: [wrist[0], wrist[1] - wristDrop - 0.0125 * reach, wrist[2]],
      segments: 24,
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
