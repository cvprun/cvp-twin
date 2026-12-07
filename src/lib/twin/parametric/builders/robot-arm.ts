import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  basisOf,
  clampBendToFloor,
  eulerOf,
  mid,
  pitchBasis,
  planeDir,
  planeLateral,
  planeNormal,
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
 * 6축 다관절 로봇 팔.
 *
 * 행렬 스택이 없으니 관절 위치를 삼각함수로 직접 누적한다 — 어깨·팔꿈치까지는
 * 팔 평면 안의 2D 문제고(planeDir), 손목부터는 롤이 평면을 벗어나므로 Basis 로
 * 자세를 누적한다. 축 이름은 산업용 컨트롤러 관례를 따른다: j4 전완 롤 ·
 * j5 손목 굽힘 · j6 플랜지 롤. 트윈의 관절 바인딩이 실 로봇의 레지스터를 무는
 * 자리라, 여기서 관례를 비틀면 화면의 팔이 실물과 다르게 꺾인다.
 *
 * 외형은 주물 산업용 로봇의 말씨다 — 안전 주황 몸체 · 둥근 머리의 어깨 요크와 한쪽
 * J2 모터 · 손목 모터 셋을 품은 전완 뒷덩어리 · 등쪽 케이블 드레스팩 · 노랑/검정 안전 링.
 */
const robotArm: ParametricBuilder = {
  id: 'robot-arm',
  nameKey: 'robotArm',
  category: 'robot',
  tags: ['robot', 'arm', '6axis', 'manipulator'],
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
      default: 1.4,
      min: 0.5,
      max: 3.5,
      step: 0.1,
      unit: 'm',
    },
    baseRadius: {
      kind: 'number',
      labelKey: 'baseRadius',
      default: 0.28,
      min: 0.15,
      max: 0.8,
      step: 0.01,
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
      default: -30,
      min: -90,
      max: 90,
      step: 1,
      unit: 'deg',
    },
    j3: {
      kind: 'number',
      labelKey: 'j3',
      default: 60,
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
      default: 0,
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
  // 배포된 씬 문서는 gripper(bool) 시절의 것이 있다. resolveParams 는 미정의
  // 키를 버리므로, 여기서 tool(enum) 로 옮기지 않으면 그리퍼를 끈 씬이 조용히
  // 그리퍼 달린 씬으로 되돌아간다.
  migrateParams: raw => {
    const out: ParamValues = {...raw};
    if (typeof raw.gripper === 'boolean' && typeof raw.tool !== 'string') {
      out.tool = raw.gripper ? 'gripper' : 'none';
    }
    return out;
  },
  build(params: ParamValues) {
    const reach = num(params.reach, 1.4);
    const baseRadius = num(params.baseRadius, 0.28);
    const j1 = num(params.j1, 0) * RAD;
    const j2 = num(params.j2, -30) * RAD;
    const j3 = num(params.j3, 60) * RAD;
    const j4 = num(params.j4, 0) * RAD;
    const j5 = num(params.j5, 0) * RAD;
    const j6 = num(params.j6, 0) * RAD;
    const tool = pick(params.tool, TOOL_OPTIONS, 'gripper');

    // 링크 길이 비율의 합이 정확히 1 이다. 팔을 완전히 폈을 때 도달 거리가
    // reach 와 어긋나면 이 파라미터로 셀 배치를 검토할 수 없다.
    const shoulderOffset = 0.1 * reach;
    const upperArm = 0.42 * reach;
    const foreArm = 0.36 * reach;
    const wristLen = 0.12 * reach;

    const plateH = 0.03;
    const pedestalH = 0.22 * reach;
    const turretH = 0.16 * reach;
    const shoulderY = plateH + pedestalH + turretH;

    // j1 이후로는 "전방과 Y 가 만드는 수직면" 안의 2D 문제로 떨어진다.
    const dir = (angle: number): P3 => planeDir(j1, angle);
    const normal = (angle: number): P3 => planeNormal(j1, angle);
    const lateral = planeLateral(j1);

    // 컨트롤러 관례상 J2 는 음수가 전방 기울기다. 아래 계산은 전부 "수직에서 앞으로
    // 벌어진 각"이라, 부호 뒤집기는 여기 한 곳에서 끝낸다.
    const a2 = -j2;

    // 실물 로봇에는 바닥 리밋이 걸려 있다. 1단: 손목 중심이 바닥(여유 포함)을
    // 뚫지 않게 J3 를 접는다. 도구 몫까지 여기서 접으면 손목을 위로 굽혀 피할 수
    // 있는 자세까지 전완째 접어 버리므로, 도구는 2단(손목 굽힘 클램프)이 맡는다.
    const elbowY = shoulderY + Math.cos(a2) * upperArm;
    const wristReach = foreArm + wristLen * 0.5;
    const clearance = 0.03 + 0.09 * reach;
    const floorLimit = Math.acos(
      Math.max(-1, Math.min(1, (clearance - elbowY) / wristReach))
    );
    // atan2 로 한 바퀴 접어 두지 않으면 |a2 + j3| 가 180도를 넘겼을 때 클램프가
    // 반대편 각을 자른다.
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

    // 링크 상자는 로컬 Y 가 링크를 향해야 한다. Ry(j1+90°)·Rx(기울기) 가 그 조합이고,
    // 그러면 로컬 X 가 저절로 관절 축(좌우)이 되어 폭·두께를 그대로 적을 수 있다.
    const linkYaw = j1 + Math.PI / 2;

    const armW = 0.11 * reach;
    const armT = 0.14 * reach;
    const foreW = 0.085 * reach;
    const foreT = 0.11 * reach;
    // 어깨 요크 볼의 중심. 바깥 면(0.115·reach)과 J2 모터 끝(0.215·reach)이 이전
    // 외형과 같은 발자국을 낸다 — 배치된 씬의 간격이 이 폭에 기대고 있다.
    const yokeHalf = armW / 2 + 0.035 * reach;
    const mesh = new MeshBuilder();
    /** 관절 축(좌우)을 따라 놓인 원통. 축 위의 [a, b] 구간을 채운다. */
    const axleSpan = (
      centre: P3,
      a: number,
      b: number,
      radius: number,
      segments = 18
    ): void => {
      mesh.cylinderBetween(step(centre, lateral, a), step(centre, lateral, b), radius, {
        segments,
      });
    };

    // 베이스 플레이트와 앵커 볼트. 로봇은 바닥에 볼트로 고정되는 설비여서, 발판이
    // 없으면 씬에서 떠 있는 것처럼 읽힌다.
    mesh.material('steel');
    mesh.lathe(
      [
        [baseRadius * 1.35, 0],
        [baseRadius * 1.35, plateH * 0.4],
        [baseRadius * 1.3, plateH],
        [0, plateH],
      ],
      {segments: 20, crease: 30}
    );
    mesh.material('metal');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2 + Math.PI / 6;
      mesh.cylinder(0.02, 0.02, 0.018, {
        at: [
          Math.cos(a) * baseRadius * 1.16,
          plateH + 0.009,
          Math.sin(a) * baseRadius * 1.16,
        ],
        segments: 6,
      });
    }
    // 바닥에 그은 안전 구역 링. 로봇 주변은 사람이 들어가면 안 되는 영역이라
    // 현장에서도 노랑/검정 줄무늬로 칠해져 있고, 배치 검토할 때 간섭을 눈으로 잡아 준다.
    for (let i = 0; i < 12; i++) {
      mesh.arcBand(baseRadius * 1.36, baseRadius * 1.55, 0.012, 30, {
        at: [0, 0.006, 0],
        rotation: {y: (i / 12) * Math.PI * 2},
        segments: 2,
        material: i % 2 === 0 ? 'warning' : 'rubber',
      });
    }

    // 고정 베이스(주물). 배선함이 여기 붙어 j1 과 함께 돌지 않는 것이 실물 배치다 —
    // 같이 돌면 케이블이 감긴다.
    const pedestalTop = plateH + pedestalH;
    mesh.material('safety');
    mesh.lathe(
      [
        [baseRadius * 1.02, plateH],
        [baseRadius * 1.02, plateH + pedestalH * 0.16],
        [baseRadius * 0.94, plateH + pedestalH * 0.24],
        [baseRadius * 0.88, pedestalTop],
        [0, pedestalTop],
      ],
      {segments: 20, crease: 30}
    );
    // 커넥터 판 — 뒤쪽(-X) 면. 글랜드 둘로 케이블이 들어온다.
    mesh.material('metal');
    mesh.bevelBox(0.05, pedestalH * 0.5, baseRadius * 0.8, {
      at: [-baseRadius * 0.93, plateH + pedestalH * 0.48, 0],
      bevel: 0.008,
    });
    mesh.material('rubber');
    for (const z of [-baseRadius * 0.18, baseRadius * 0.18]) {
      mesh.cylinder(0.026, 0.03, 0.06, {
        at: [-baseRadius * 0.93 - 0.05, plateH + pedestalH * 0.45, z],
        rotation: {z: Math.PI / 2},
        segments: 12,
      });
    }

    // 여기부터 j1 과 함께 도는 부분. 선회 이음매(검은 띠)가 고정부와 회전부를 가른다.
    const forward: P3 = [Math.cos(j1), 0, -Math.sin(j1)];
    const turretBase = pedestalTop;
    mesh.material('steel');
    mesh.cylinder(baseRadius * 0.9, baseRadius * 0.9, 0.012 * reach, {
      at: [0, turretBase + 0.006 * reach, 0],
      segments: 20,
      caps: false,
    });
    const carouselTop = turretBase + turretH * 0.45;
    mesh.material('safety');
    mesh.lathe(
      [
        [baseRadius * 0.96, turretBase + 0.012 * reach],
        [baseRadius * 0.96, carouselTop - turretH * 0.12],
        [baseRadius * 0.84, carouselTop],
        [0, carouselTop],
      ],
      {segments: 20, crease: 30}
    );
    // J1 모터 — 캐러셀 뒤에 세로로 선다. 원통 몸체 위에서 방향을 읽히게 하는 두 번째 단서다.
    const j1MotorR = Math.min(0.05 * reach, baseRadius * 0.28);
    const j1Motor = step([0, carouselTop, 0], forward, -baseRadius * 0.55);
    mesh.material('steel');
    mesh.cylinder(j1MotorR, j1MotorR, turretH * 0.5, {
      at: [j1Motor[0], carouselTop + turretH * 0.25, j1Motor[2]],
      segments: 16,
    });
    mesh.material('rubber');
    mesh.cylinder(j1MotorR * 0.7, j1MotorR * 0.7, turretH * 0.12, {
      at: [j1Motor[0], carouselTop + turretH * 0.56, j1Motor[2]],
      segments: 12,
    });

    // 어깨 요크 — 캐러셀에서 솟은 두 뺨. 둥근 윗머리가 J2 축을 감싸 주물처럼 읽힌다.
    const cheekR = 0.11 * reach;
    const cheekT = 0.05 * reach;
    const cheekBottom = carouselTop - 0.01 * reach;
    mesh.material('safety');
    for (const side of [1, -1]) {
      const c = step(shoulder, lateral, yokeHalf * side);
      axleSpan(c, -cheekT / 2, cheekT / 2, cheekR);
      const boxH = shoulder[1] - cheekBottom;
      if (boxH > 1e-3) {
        mesh.bevelBox(cheekR * 2, boxH, cheekT, {
          at: [c[0], cheekBottom + boxH / 2, c[2]],
          rotation: {y: j1},
          bevel: 0.008 * reach,
        });
      }
    }
    // J2 감속기 + 모터 — 한쪽에만 붙는 비대칭이 로봇 팔다운 인상을 만든다.
    axleSpan(shoulder, yokeHalf + cheekT / 2, yokeHalf + 0.07 * reach, 0.085 * reach);
    mesh.material('steel');
    axleSpan(shoulder, yokeHalf + 0.07 * reach, 0.2 * reach, 0.055 * reach);
    mesh.material('rubber');
    axleSpan(shoulder, 0.2 * reach, 0.215 * reach, 0.04 * reach, 16);
    mesh.material('metal');
    axleSpan(
      shoulder,
      -yokeHalf - cheekT / 2 - 0.004 * reach,
      yokeHalf + cheekT / 2,
      0.045 * reach,
      16
    );

    // 상완 — 모서리를 깎은 주물 슬래브와 양 끝 허브.
    const upperRot = {y: linkYaw, x: a2};
    mesh.material('safety');
    mesh.bevelBox(armW, upperArm, armT, {
      at: mid(shoulder, elbow),
      rotation: upperRot,
      bevel: 0.016 * reach,
    });
    axleSpan(shoulder, -armW / 2, armW / 2, 0.095 * reach);
    // 명판 — 큰 옆면이 비어 있지 않게.
    mesh.material('metal');
    for (const side of [1, -1]) {
      mesh.box(0.002 * reach, upperArm * 0.28, armT * 0.42, {
        at: step(mid(shoulder, elbow), lateral, (armW / 2 + 0.001 * reach) * side),
        rotation: upperRot,
      });
    }

    // 케이블 드레스팩은 링크 등쪽으로 뺀다. 굽는 쪽에 두면 팔을 접었을 때 파고든다.
    // 클램프 둘이 팔에 물려 있어야 허공에 뜬 호스로 보이지 않는다.
    const back = (angle: number, off: number, along: number, from: P3, d: P3): P3 =>
      step(step(from, d, along), normal(angle), -off);
    const packOff = armT / 2 + 0.03 * reach;
    const packA = back(a2, packOff, upperArm * 0.1, shoulder, armDir);
    const packB = back(a2, packOff, upperArm * 0.9, shoulder, armDir);
    mesh.material('rubber');
    mesh.cylinderBetween(packA, packB, 0.026 * reach, {segments: 12});
    for (const t of [0.3, 0.7]) {
      mesh.box(0.06 * reach, 0.03 * reach, 0.04 * reach, {
        at: back(a2, armT / 2 + 0.015 * reach, upperArm * t, shoulder, armDir),
        rotation: upperRot,
        material: 'metal',
      });
    }

    // 팔꿈치 — J3 허브. 기본 자세에서 에셋 높이를 정하는 파트라 반지름을 지킨다.
    mesh.material('safety');
    axleSpan(elbow, -(armW / 2 + 0.03 * reach), armW / 2 + 0.03 * reach, 0.075 * reach);
    mesh.material('steel');
    for (const side of [1, -1]) {
      axleSpan(
        elbow,
        side * (armW / 2 + 0.03 * reach),
        side * (armW / 2 + 0.042 * reach),
        0.05 * reach,
        16
      );
    }

    // 전완 — 팔꿈치 뒤로 손목 모터 셋을 품은 뒷덩어리가 나오고, 앞은 가늘어지는
    // 원통이 손목까지 간다. 한 덩어리 상자로 두면 팔이 어느 쪽으로 뻗었는지
    // 실루엣만으로는 구분되지 않는다.
    const foreRot = {y: linkYaw, x: a3};
    const rearLen = 0.13 * reach;
    mesh.material('safety');
    mesh.bevelBox(foreW * 1.15, rearLen + 0.08 * reach, foreT * 1.1, {
      at: step(elbow, foreDir, (0.08 * reach - rearLen) / 2),
      rotation: foreRot,
      bevel: 0.014 * reach,
    });
    mesh.material('steel');
    for (const off of [-0.028, 0, 0.028]) {
      const root = step(step(elbow, foreDir, -rearLen), lateral, off * reach);
      mesh.cylinderBetween(root, step(root, foreDir, -0.025 * reach), 0.016 * reach, {
        segments: 12,
      });
    }
    // 팔꿈치에서 뒷덩어리로 넘어가는 케이블.
    mesh.cylinderBetween(
      packB,
      back(a3, foreT * 0.55, -rearLen * 0.6, elbow, foreDir),
      0.022 * reach,
      {segments: 10, material: 'rubber'}
    );
    mesh.material('safety');
    mesh.cylinderBetween(
      step(elbow, foreDir, 0.07 * reach),
      step(elbow, foreDir, foreArm - 0.01 * reach),
      0.052 * reach,
      {segments: 20, radiusEnd: 0.044 * reach, caps: false}
    );

    // 손목부터는 롤이 팔 평면을 벗어난다. Basis 로 자세를 누적하고 MeshBuilder
    // 에는 eulerOf 로 되돌린다. 굽힘점은 손목 구간의 중앙 — 곧게 편 자세에서
    // 플랜지가 옛 위치(wrist + wristLen)와 같아야 reach 계약이 유지된다.
    const wristCentre = step(wrist, foreDir, wristLen * 0.5);
    const rolled = rollBasis(basisOf({y: linkYaw, x: a3}), j4);

    // 바닥 리밋 2단 — 도구 끝이 바닥을 뚫지 않게 손목 굽힘을 접는다. 바닥
    // 목표에 도구의 반경 부피(0.1·reach — 그리퍼 손가락·석션 컵의 축 직각
    // 돌출)를 더한다: 롤(j4) 이 도구를 눕히면 바닥에 먼저 닿는 것은 끝점이
    // 아니라 옆구리다.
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

    // J4 이음매(검은 띠) — 여기서부터 롤을 따라 돈다.
    mesh.material('steel');
    mesh.cylinderBetween(
      step(wrist, foreDir, -0.012 * reach),
      step(wrist, foreDir, 0.004 * reach),
      0.046 * reach,
      {segments: 16, caps: false}
    );
    // 손목 포크 — 롤 하우징에서 갈라진 두 뺨이 굽힘 축(롤을 따라 도는 로컬 X)을
    // 잡는다. j4 롤이 이 뺨의 방향으로 화면에 드러난다.
    mesh.material('safety');
    mesh.cylinderBetween(
      step(wrist, foreDir, 0.004 * reach),
      step(wrist, foreDir, wristLen * 0.5 - 0.045 * reach),
      0.046 * reach,
      {segments: 16}
    );
    const forkRot = eulerOf(rolled);
    for (const side of [1, -1]) {
      mesh.bevelBox(0.022 * reach, 0.07 * reach, 0.084 * reach, {
        at: step(
          step(wristCentre, rolled.y, -0.03 * reach),
          rolled.x,
          0.047 * reach * side
        ),
        rotation: forkRot,
        bevel: 0.006 * reach,
      });
    }
    // 굽힘 너클과 양끝 베어링 캡.
    mesh.cylinderBetween(
      step(wristCentre, rolled.x, -0.036 * reach),
      step(wristCentre, rolled.x, 0.036 * reach),
      0.042 * reach,
      {segments: 16}
    );
    mesh.material('steel');
    mesh.cylinderBetween(
      step(wristCentre, rolled.x, -0.06 * reach),
      step(wristCentre, rolled.x, 0.06 * reach),
      0.026 * reach,
      {segments: 16}
    );
    // 굽힘 이후는 toolDir 을 따른다 — J6 넥과 플랜지 디스크. 플랜지 면이 정확히
    // flange 에 오게 둬야 도구 어댑터와 같은 평면에 겹치지 않는다.
    mesh.material('safety');
    mesh.cylinderBetween(
      wristCentre,
      step(flange, toolDir, -0.014 * reach),
      0.036 * reach,
      {segments: 16, radiusEnd: 0.04 * reach}
    );
    mesh.material('metal');
    mesh.cylinderBetween(step(flange, toolDir, -0.014 * reach), flange, 0.045 * reach, {
      segments: 20,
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

export default robotArm;
