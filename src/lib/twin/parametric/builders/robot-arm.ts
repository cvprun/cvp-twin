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
    // 관절 하우징은 그 축에 꽂히는 원통이라 Rx(90°) 쪽을 쓴다.
    const linkYaw = j1 + Math.PI / 2;
    const axle = {x: Math.PI / 2, y: j1};

    const armW = 0.11 * reach;
    const armT = 0.14 * reach;
    const foreW = 0.085 * reach;
    const foreT = 0.11 * reach;
    const yokeHalf = armW / 2 + 0.035 * reach;

    const mesh = new MeshBuilder();

    // 베이스 플레이트와 앵커. 로봇은 바닥에 볼트로 고정되는 설비여서, 발판이 없으면
    // 씬에서 떠 있는 것처럼 읽힌다.
    mesh.material('frame');
    mesh.cylinder(baseRadius * 1.3, baseRadius * 1.35, plateH, {
      at: [0, plateH / 2, 0],
      segments: 20,
    });
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      mesh.box(0.07, 0.02, 0.07, {
        at: [
          Math.cos(a) * baseRadius * 1.12,
          plateH + 0.01,
          Math.sin(a) * baseRadius * 1.12,
        ],
      });
    }
    // 바닥에 그은 안전 구역 링. 로봇 주변은 사람이 들어가면 안 되는 영역이라
    // 현장에서도 실제로 칠해져 있고, 배치 검토할 때 간섭을 눈으로 잡아 준다.
    mesh.arcBand(baseRadius * 1.36, baseRadius * 1.55, 0.012, 360, {
      at: [0, 0.006, 0],
      segments: 24,
      material: 'warning',
    });

    // 고정 베이스. 배선함이 여기 붙어 j1 과 함께 돌지 않는 것이 실물 배치다 —
    // 같이 돌면 케이블이 감긴다.
    mesh.material('frame');
    mesh.cylinder(baseRadius * 0.88, baseRadius, pedestalH, {
      at: [0, plateH + pedestalH / 2, 0],
      segments: 20,
      caps: false,
    });
    mesh.material('metal');
    mesh.box(0.1, pedestalH * 0.5, baseRadius * 1.1, {
      at: [-baseRadius * 0.9, plateH + pedestalH * 0.45, 0],
    });
    for (const z of [-0.06, 0.06]) {
      mesh.cylinder(0.028, 0.028, 0.07, {
        at: [-baseRadius * 0.95 - 0.05, plateH + pedestalH * 0.45, z],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
    }

    // 여기부터 j1 과 함께 도는 부분. 원통은 돌려도 표가 안 나므로 어깨 요크가
    // 방향을 읽히게 하는 유일한 파트다.
    mesh.material('accent');
    mesh.cylinder(baseRadius * 0.78, baseRadius * 0.98, turretH, {
      at: [0, plateH + pedestalH + turretH / 2, 0],
      segments: 18,
      caps: false,
    });
    for (const side of [1, -1]) {
      mesh.box(0.26 * reach, 0.22 * reach, 0.05 * reach, {
        at: step(shoulder, lateral, yokeHalf * side),
        rotation: {y: j1},
      });
    }

    mesh.material('metal');
    mesh.cylinder(0.085 * reach, 0.085 * reach, yokeHalf * 2 + 0.05 * reach, {
      at: shoulder,
      rotation: axle,
      segments: 16,
    });
    // J2 감속기 캔. 한쪽에만 붙는 비대칭이 로봇 팔다운 인상을 만든다.
    mesh.cylinder(0.07 * reach, 0.075 * reach, 0.09 * reach, {
      at: step(shoulder, lateral, yokeHalf + 0.08 * reach),
      rotation: axle,
      segments: 14,
    });
    // 어깨 뒤 카운터웨이트. 실물에서 팔 무게를 받는 덩어리이고, 없으면 어깨가
    // 앞으로만 뻗은 외팔보처럼 보인다.
    mesh.box(armW * 1.3, 0.16 * reach, armT * 0.9, {
      at: step(shoulder, armDir, -0.11 * reach),
      rotation: {y: linkYaw, x: a2},
    });

    mesh.material('accent');
    mesh.box(armW, upperArm, armT, {
      at: mid(shoulder, elbow),
      rotation: {y: linkYaw, x: a2},
    });
    // 케이블 드레스팩은 링크 등쪽으로 뺀다. 굽는 쪽에 두면 팔을 접었을 때 파고든다.
    mesh.material('rubber');
    mesh.cylinder(0.028 * reach, 0.028 * reach, upperArm * 0.82, {
      at: step(mid(shoulder, elbow), normal(a2), -(armT / 2 + 0.03 * reach)),
      rotation: {y: linkYaw, x: a2},
      segments: 10,
      caps: false,
    });

    mesh.material('metal');
    mesh.cylinder(0.075 * reach, 0.075 * reach, armW + 0.07 * reach, {
      at: elbow,
      rotation: axle,
      segments: 16,
    });

    // 전완은 뿌리가 굵고 손목 쪽이 가는 2 단이다. 한 덩어리 상자로 두면 팔이
    // 어느 쪽으로 뻗었는지 실루엣만으로는 구분되지 않는다.
    mesh.material('accent');
    mesh.box(foreW, foreArm * 0.62, foreT, {
      at: step(elbow, foreDir, foreArm * 0.31),
      rotation: {y: linkYaw, x: a3},
    });
    mesh.material('metal');
    mesh.cylinder(foreW * 0.45, foreW * 0.5, foreArm * 0.45, {
      at: step(elbow, foreDir, foreArm * 0.78),
      rotation: {y: linkYaw, x: a3},
      segments: 12,
      caps: false,
    });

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

    // 손목 하우징 — 전완 축을 따라 굽힘점까지.
    mesh.cylinder(0.055 * reach, 0.062 * reach, 0.1 * reach, {
      at: step(wristCentre, foreDir, -0.05 * reach),
      rotation: {y: linkYaw, x: a3},
      segments: 14,
    });
    // 굽힘 관절 너클 — 굽힘 축(롤을 따라 도는 로컬 X)에 꽂히는 원통. j4 롤이
    // 이 축의 방향으로 화면에 드러난다.
    const neg = (v: P3): P3 => [-v[0], -v[1], -v[2]];
    mesh.cylinder(0.05 * reach, 0.05 * reach, 0.13 * reach, {
      at: wristCentre,
      rotation: eulerOf({x: rolled.y, y: rolled.x, z: neg(rolled.z)}),
      segments: 14,
    });
    // 굽힘 이후는 toolDir 을 따른다 — 넥과 플랜지 디스크.
    mesh.cylinder(0.04 * reach, 0.045 * reach, wristLen * 0.5, {
      at: mid(wristCentre, flange),
      rotation: eulerOf(bent),
      segments: 12,
    });
    mesh.cylinder(0.05 * reach, 0.05 * reach, 0.022 * reach, {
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

export default robotArm;
