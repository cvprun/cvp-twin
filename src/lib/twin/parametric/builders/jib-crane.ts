import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {step, type P3} from '@/lib/twin/parametric/builders/arm-chain';
import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 지브 크레인(기둥형).
 *
 * 기둥 하나에 붐이 매달려 선회하는, 작업 셀 옆에 서는 소형 크레인이다. 선회는
 * 로봇팔의 1축과 같은 문제라 관절 체인의 누적 헬퍼(`step`)를 그대로 쓴다 —
 * 비로봇 빌더가 `arm-chain` 을 재사용하는 첫 자리다.
 */
const jibCrane: ParametricBuilder = {
  id: 'jib-crane',
  nameKey: 'jibCrane',
  category: 'vehicle',
  tags: ['crane', 'jib', 'slew', 'lifting', 'workcell'],
  anim: [
    {name: 'slew', kind: 'joint'},
    {name: 'trolley', kind: 'lift'},
    {name: 'hoist', kind: 'lift'},
  ],
  params: {
    boomLength: {
      kind: 'number',
      labelKey: 'boomLength',
      default: 3,
      min: 1.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.4,
      min: 2,
      max: 7,
      step: 0.1,
      unit: 'm',
    },
    slew: {
      kind: 'number',
      labelKey: 'slew',
      default: 0,
      min: -180,
      max: 180,
      step: 5,
      unit: 'deg',
    },
    trolley: {
      kind: 'number',
      labelKey: 'trolleyPos',
      default: 0.7,
      min: 0,
      max: 1,
      step: 0.01,
    },
    hoist: {
      kind: 'number',
      labelKey: 'hoist',
      default: 0.4,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const boomLength = num(params.boomLength, 3);
    const height = num(params.height, 3.4);
    const slew = num(params.slew, 0) * RAD;
    const trolley = Math.min(1, Math.max(0, num(params.trolley, 0.7)));
    const hoist = Math.min(1, Math.max(0, num(params.hoist, 0.4)));

    const baseR = Math.max(0.4, height * 0.16);
    const colR = Math.max(0.11, height * 0.045);
    const plateH = 0.08;
    const boomY = height - 0.3;
    const boomH = Math.max(0.24, boomLength * 0.08);

    // 붐이 뻗는 방향. 회전 0 에서 +X 를 향하고, MeshBuilder 의 `rotation.y` 가
    // 로컬 +X 를 보내는 곳과 정확히 같다 — 그래서 파트마다 {y: slew} 만 주면 된다.
    const outward: P3 = [Math.cos(slew), 0, -Math.sin(slew)];
    const pivot: P3 = [0, boomY, 0];

    const mesh = new MeshBuilder();

    // 베이스 플레이트와 앵커 — 지브 크레인은 바닥에 볼트로 고정된다.
    mesh.material('frame');
    mesh.cylinder(baseR, baseR * 1.05, plateH, {
      at: [0, plateH / 2, 0],
      segments: 20,
    });
    mesh.material('metal');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh.cylinder(0.035, 0.035, 0.06, {
        at: [Math.cos(a) * baseR * 0.78, plateH + 0.03, Math.sin(a) * baseR * 0.78],
        segments: 6,
      });
    }

    // 고정 기둥과 선회 베어링.
    mesh.material('frame');
    mesh.cylinder(colR * 0.92, colR, height - plateH - 0.2, {
      at: [0, plateH + (height - plateH - 0.2) / 2, 0],
      segments: 16,
      caps: false,
    });
    mesh.material('metal');
    mesh.cylinder(colR * 1.25, colR * 1.25, 0.12, {
      at: [0, boomY - 0.4, 0],
      segments: 16,
    });
    mesh.cylinder(colR * 1.2, colR * 1.2, 0.1, {
      at: [0, height - 0.05, 0],
      segments: 16,
    });

    // 붐 — 선회각을 따라 바깥으로 뻗는다. 상자 회전은 y 만 주면 되고, 그 안에서
    // 트롤리가 붐을 탄다.
    const boomMid = step(pivot, outward, boomLength / 2);
    mesh.material('accent');
    mesh.box(boomLength, boomH, 0.22, {
      at: boomMid,
      rotation: {y: slew},
    });
    // 하부 플랜지(트롤리 주행면)와 끝단 스토퍼.
    mesh.material('metal');
    mesh.box(boomLength, 0.06, 0.34, {
      at: [boomMid[0], boomY - boomH / 2 - 0.03, boomMid[2]],
      rotation: {y: slew},
    });
    mesh.material('warning');
    mesh.box(0.08, boomH * 0.9, 0.3, {
      at: step(pivot, outward, boomLength - 0.04),
      rotation: {y: slew},
    });

    // 타이 로드 — 기둥 머리에서 붐 중간을 당긴다. 이게 없으면 붐이 처져 보인다.
    const tieTop: P3 = [0, height - 0.1, 0];
    const tieEnd = step(pivot, outward, boomLength * 0.72);
    const tieVec: P3 = [
      tieEnd[0] - tieTop[0],
      tieEnd[1] - tieTop[1],
      tieEnd[2] - tieTop[2],
    ];
    const tieLen = Math.hypot(tieVec[0], tieVec[1], tieVec[2]);
    mesh.material('metal');
    mesh.cylinder(0.028, 0.028, tieLen, {
      at: [
        (tieTop[0] + tieEnd[0]) / 2,
        (tieTop[1] + tieEnd[1]) / 2,
        (tieTop[2] + tieEnd[2]) / 2,
      ],
      // 로드 축(로컬 +Y)이 sinγ·outward + cosγ·up 으로 가므로, 수평 성분과
      // 수직 성분의 atan2 가 곧 z 회전이다.
      rotation: {y: slew, z: Math.atan2(boomLength * 0.72, tieVec[1])},
      segments: 8,
    });

    // 트롤리와 후크 — 붐 위 위치는 trolley, 인양은 hoist 가 정한다.
    const trolleyAt = step(pivot, outward, boomLength * (0.18 + trolley * 0.76));
    mesh.material('accent');
    mesh.box(0.34, 0.24, 0.28, {
      at: [trolleyAt[0], boomY - boomH / 2 - 0.15, trolleyAt[2]],
      rotation: {y: slew},
    });

    const hookTop = boomY - boomH / 2 - 0.28;
    const hookY = hookTop - hoist * (hookTop - 0.35);
    mesh.material('metal');
    mesh.cylinder(0.016, 0.016, hookTop - hookY, {
      at: [trolleyAt[0], (hookTop + hookY) / 2, trolleyAt[2]],
      segments: 6,
    });
    mesh.material('warning');
    mesh.box(0.16, 0.14, 0.2, {
      at: [trolleyAt[0], hookY - 0.07, trolleyAt[2]],
      rotation: {y: slew},
    });
    mesh.material('metal');
    mesh.arcBand(0.05, 0.085, 0.04, 280, {
      at: [trolleyAt[0], hookY - 0.18, trolleyAt[2]],
      rotation: {x: Math.PI / 2, y: slew},
      segments: 12,
    });

    return mesh.finish();
  },
};

export default jibCrane;
