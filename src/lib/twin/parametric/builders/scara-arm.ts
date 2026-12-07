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
 * 외형은 실물 SCARA 의 말씨를 따른다 — 밝은 회색(`housing`) 몸체 · 납작한 두 팔 ·
 * 팔 2 위의 모터 덮개 · 크롬 퀼 · 몸체에서 팔 2 로 넘어가는 케이블 덕트 고리.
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
    const elbowAt: P3 = [elbow[0], y1, elbow[2]];
    const wristAt: P3 = [wristTop[0], y2, wristTop[2]];

    // 베이스 — 볼트로 물린 원반 위에 모서리를 깎은 기둥 몸체. 몸체 아랫단(바닥 위
    // 0.05~0.3 m)에는 디테일을 두지 않는다 — 그 대역은 퀼이 내려온 자리로만 차야
    // 행정이 읽힌다(시험이 그 대역을 잰다).
    mesh.material('steel');
    mesh.lathe(
      [
        [0.15 * h, 0],
        [0.15 * h, plateH * 0.5],
        [0.14 * h, plateH],
        [0, plateH],
      ],
      {segments: 24, crease: 30}
    );
    mesh.material('metal');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      mesh.cylinder(0.012 * h, 0.012 * h, 0.01 * h, {
        at: [Math.cos(a) * 0.125 * h, plateH + 0.005 * h, Math.sin(a) * 0.125 * h],
        segments: 6,
      });
    }
    const bodyTop = y1 - 0.07 * h;
    mesh.material('housing');
    mesh.bevelBox(0.19 * h, bodyTop - plateH, 0.17 * h, {
      at: [0, (plateH + bodyTop) / 2, 0],
      bevel: 0.012 * h,
    });
    // 뒤쪽 커넥터 판 + 케이블 글랜드 둘.
    mesh.material('metal');
    mesh.box(0.006 * h, 0.2 * h, 0.12 * h, {at: [-0.098 * h, 0.7 * h, 0]});
    mesh.material('rubber');
    for (const z of [-0.03 * h, 0.03 * h]) {
      mesh.cylinderBetween(
        [-0.1 * h, 0.66 * h, z],
        [-0.13 * h, 0.66 * h, z],
        0.014 * h,
        {
          segments: 10,
        }
      );
    }
    mesh.material('led');
    mesh.box(0.004 * h, 0.012 * h, 0.03 * h, {at: [-0.1 * h, 0.77 * h, 0]});

    // 어깨 하우징(J1 구동부) — 몸체 위에서 링크 1 뿌리를 감싼다. accent 띠가 고정부와
    // 회전부를 가른다.
    mesh.material('housing');
    mesh.cylinder(0.1 * h, 0.105 * h, 0.14 * h, {at: [0, y1, 0], segments: 24});
    mesh.cylinder(0.106 * h, 0.106 * h, 0.012 * h, {
      at: [0, y1 - 0.05 * h, 0],
      segments: 24,
      caps: false,
      material: 'accent',
    });

    // 링크 1 — 둥근 두 끝을 잇는 납작한 하우징. 윗면에 accent 띠.
    mesh.bevelBox(link1, armH, 0.14 * h, {
      at: mid(shoulder, elbowAt),
      rotation: {y: theta1},
      bevel: 0.012 * h,
    });
    mesh.box(link1 * 0.6, 0.002 * h, 0.03 * h, {
      at: [
        (shoulder[0] + elbowAt[0]) / 2,
        y1 + armH / 2 + 0.001 * h,
        (shoulder[2] + elbowAt[2]) / 2,
      ],
      rotation: {y: theta1},
      material: 'accent',
    });

    // 팔꿈치 하우징(J2) — 링크 1 층에서 링크 2 층까지 내려온다.
    mesh.cylinder(0.075 * h, 0.08 * h, 0.18 * h, {
      at: [elbow[0], (y1 + y2) / 2, elbow[2]],
      segments: 24,
    });

    // 링크 2 — 한 층 아래, 더 가늘게. 위에 J3·J4 모터를 품은 덮개가 솟는다.
    mesh.bevelBox(link2, armH * 0.85, 0.11 * h, {
      at: mid(elbowAt, wristAt),
      rotation: {y: theta2},
      bevel: 0.01 * h,
    });
    const coverAt = step(elbowAt, horiz(theta2), link2 * 0.55);
    const coverTop = y2 + armH * 0.425 + 0.1 * h;
    mesh.bevelBox(link2 * 0.5, 0.1 * h, 0.1 * h, {
      at: [coverAt[0], coverTop - 0.05 * h, coverAt[2]],
      rotation: {y: theta2},
      bevel: 0.016 * h,
    });

    // 퀼 하우징(볼스크류 구동부)과 퀼 축. 축이 하우징 위로 삐져나오는 것이
    // SCARA 의 두 번째 정체성이다 — 내려간 만큼 위가 줄어드는 것이 보여야
    // 행정이 읽힌다.
    mesh.cylinder(0.05 * h, 0.055 * h, 0.14 * h, {
      at: wristAt,
      segments: 20,
    });
    mesh.cylinder(0.056 * h, 0.056 * h, 0.01 * h, {
      at: [wristAt[0], y2 + 0.05 * h, wristAt[2]],
      segments: 20,
      caps: false,
      material: 'accent',
    });
    mesh.material('chrome');
    mesh.cylinder(0.026 * h, 0.026 * h, quillLen, {
      at: [wristTop[0], quillBottom + quillLen / 2, wristTop[2]],
      segments: 14,
    });
    // 손목 허브 — 여기서부터 wrist 회전을 따라 돈다.
    mesh.material('metal');
    mesh.cylinder(0.04 * h, 0.045 * h, 0.035 * h, {
      at: [wristTop[0], quillBottom + 0.0175 * h, wristTop[2]],
      segments: 16,
    });

    // 케이블 덕트 — 몸체 뒤 위에서 링크 2 덮개로 넘어가는 고리. SCARA 를 한눈에
    // 알아보게 하는 실루엣이다. 3차 베지어를 짧은 마디로 잇는다.
    const p0: P3 = [-0.05 * h, y1 + 0.07 * h, 0];
    const p3: P3 = [coverAt[0], coverTop, coverAt[2]];
    const p1: P3 = [p0[0], p0[1] + 0.2 * h, p0[2]];
    const p2: P3 = [p3[0], p3[1] + 0.2 * h, p3[2]];
    const bezier = (t: number): P3 => {
      const u = 1 - t;
      const [a, b, c, d] = [u * u * u, 3 * u * u * t, 3 * u * t * t, t * t * t];
      return [0, 1, 2].map(k => a * p0[k] + b * p1[k] + c * p2[k] + d * p3[k]) as P3;
    };
    mesh.material('rubber');
    const ductSteps = 8;
    // 마디를 조금씩 겹쳐 잇는다. 끝을 맞대기만 하면 꺾인 자리마다 틈이 벌어진다.
    for (let i = 0; i < ductSteps; i++) {
      const t0 = Math.max(0, (i - 0.2) / ductSteps);
      const t1 = Math.min(1, (i + 1.2) / ductSteps);
      mesh.cylinderBetween(bezier(t0), bezier(t1), 0.016 * h, {
        segments: 10,
        caps: i === 0 || i === ductSteps - 1,
      });
    }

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
