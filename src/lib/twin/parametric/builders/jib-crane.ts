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
 *
 * 모습: 보강 리브가 둘린 강철 베이스 위에 주황 기둥이 서고, 선회 베어링 위의 머리
 * 칼라가 주황 I 형 붐과 타이 로드를 함께 돌린다. 붐 하부 플랜지를 트롤리가 타고,
 * 그 밑의 전동 호이스트에서 와이어가 노란 훅 블록으로 내려간다. 선회하지 않는 파트는
 * 모두 베이스 반경 안에 있어, 어느 각도에서도 도달 반경이 같다.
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
    const boomTop = boomY + boomH / 2;
    const boomBottom = boomY - boomH / 2;

    // 붐이 뻗는 방향. 회전 0 에서 +X 를 향하고, MeshBuilder 의 `rotation.y` 가
    // 로컬 +X 를 보내는 곳과 정확히 같다 — 그래서 파트마다 {y: slew} 만 주면 된다.
    // `lateral` 은 붐을 가로지르는 수평 방향(로컬 +Z 가 가는 곳)이다.
    const outward: P3 = [Math.cos(slew), 0, -Math.sin(slew)];
    const lateral: P3 = [Math.sin(slew), 0, Math.cos(slew)];
    const pivot: P3 = [0, boomY, 0];
    const turn = {y: slew};

    const mesh = new MeshBuilder();

    // ── 고정부: 베이스 · 기둥 · 선회 베어링 ──────────────────
    // 베이스 플레이트와 앵커 — 지브 크레인은 바닥에 볼트로 고정된다.
    mesh.material('steel');
    mesh.cylinder(baseR, baseR * 1.05, plateH, {
      at: [0, plateH / 2, 0],
      segments: 24,
    });
    // 기둥 밑동의 보강 리브 여섯 — 삼각 단면을 세워 기둥 둘레에 돌린다.
    const ribH = Math.min(0.5, height * 0.12);
    const ribRun = Math.max(0.05, baseR * 0.72 - colR);
    for (let i = 0; i < 6; i++) {
      const a = ((i + 0.5) / 6) * Math.PI * 2;
      mesh.extrude(
        [
          [colR * 0.95, 0],
          [colR * 0.95 + ribRun, 0],
          [colR * 0.95, ribH],
        ],
        0.025,
        {at: [0, plateH, 0], rotation: {y: a}}
      );
    }
    mesh.material('metal');
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      mesh.cylinder(0.035, 0.035, 0.05, {
        at: [Math.cos(a) * baseR * 0.8, plateH + 0.025, Math.sin(a) * baseR * 0.8],
        segments: 6,
      });
    }

    const bearingY = boomBottom - 0.15;
    mesh.material('safety');
    mesh.cylinder(colR * 0.92, colR, bearingY - plateH, {
      at: [0, (bearingY + plateH) / 2, 0],
      segments: 18,
      caps: false,
    });
    mesh.material('steel');
    mesh.cylinder(colR * 1.32, colR * 1.32, 0.08, {
      at: [0, bearingY + 0.04, 0],
      segments: 18,
    });

    // ── 선회부: 머리 칼라 · 붐 · 타이 로드 ───────────────────
    // 칼라는 축대칭이라 선회와 무관하게 그려도 된다. 꼭대기 캡이 곧 전고다.
    mesh.material('safety');
    mesh.cylinder(colR * 1.15, colR * 1.15, height - 0.08 - (bearingY + 0.08), {
      at: [0, (height - 0.08 + bearingY + 0.08) / 2, 0],
      segments: 18,
      caps: false,
    });
    // 붐 — 위아래 플랜지와 웨브의 I 형강. 하부 플랜지가 트롤리 주행면이다.
    const rootAt = colR * 0.9;
    const boomLen = boomLength - rootAt;
    const boomMid = step(pivot, outward, rootAt + boomLen / 2);
    const flangeT = 0.03;
    const flangeW = 0.2;
    mesh.box(boomLen, flangeT, flangeW, {
      at: [boomMid[0], boomTop - flangeT / 2, boomMid[2]],
      rotation: turn,
    });
    mesh.box(boomLen, boomH - flangeT * 2, 0.04, {at: boomMid, rotation: turn});
    mesh.box(boomLen, flangeT, flangeW, {
      at: [boomMid[0], boomBottom + flangeT / 2, boomMid[2]],
      rotation: turn,
    });
    // 웨브 보강판 — 붐 길이를 따라 0.6 m 남짓마다.
    const stiffeners = Math.max(2, Math.round(boomLen / 0.6));
    for (let i = 1; i < stiffeners; i++) {
      const at = step(pivot, outward, rootAt + (i * boomLen) / stiffeners);
      for (const sign of [1, -1]) {
        mesh.box(0.012, boomH - flangeT * 2, flangeW / 2 - 0.025, {
          at: step(at, lateral, sign * (0.02 + (flangeW / 2 - 0.025) / 2)),
          rotation: turn,
        });
      }
    }

    mesh.material('steel');
    mesh.cylinder(colR * 1.25, colR * 1.25, 0.08, {
      at: [0, height - 0.04, 0],
      segments: 18,
    });
    // 끝단 판.
    mesh.box(0.02, boomH, flangeW, {
      at: step(pivot, outward, boomLength - 0.01),
      rotation: turn,
    });

    // 타이 로드 — 기둥 머리에서 붐 중간을 당긴다. 이게 없으면 붐이 처져 보인다.
    const tieTop = step([0, height - 0.12, 0], outward, colR * 1.1);
    const tieEnd = step([0, boomTop + 0.02, 0], outward, boomLength * 0.72);
    mesh.material('chrome');
    mesh.cylinderBetween(tieTop, tieEnd, 0.022, {segments: 8});
    mesh.material('steel');
    mesh.box(0.1, 0.05, 0.06, {
      at: [tieEnd[0], boomTop + 0.025, tieEnd[2]],
      rotation: turn,
    });

    // 끝단 스토퍼 — 하부 플랜지 위 고무 완충.
    mesh.material('rubber');
    for (const sign of [1, -1]) {
      mesh.box(0.05, 0.06, 0.05, {
        at: step(
          step([0, boomBottom + flangeT + 0.03, 0], outward, boomLength - 0.06),
          lateral,
          sign * 0.06
        ),
        rotation: turn,
      });
    }

    // ── 트롤리 · 호이스트 · 훅 ─────────────────────────────
    // 붐 위 위치는 trolley, 인양은 hoist 가 정한다.
    const trolleyAt = step(pivot, outward, boomLength * (0.18 + trolley * 0.76));
    const trolleyY = boomBottom;
    mesh.material('steel');
    for (const sign of [1, -1]) {
      mesh.box(0.3, 0.14, 0.02, {
        at: step(
          [trolleyAt[0], trolleyY - 0.02, trolleyAt[2]],
          lateral,
          sign * (flangeW / 2 + 0.03)
        ),
        rotation: turn,
      });
    }
    mesh.material('metal');
    for (const along of [0.09, -0.09]) {
      for (const sign of [1, -1]) {
        mesh.cylinder(0.035, 0.035, 0.03, {
          at: step(
            step(
              [trolleyAt[0], trolleyY + flangeT + 0.035, trolleyAt[2]],
              outward,
              along
            ),
            lateral,
            sign * (flangeW / 2 - 0.005)
          ),
          rotation: {x: Math.PI / 2, y: slew},
          segments: 8,
        });
      }
    }
    // 전동 호이스트 — 판금 몸통과 옆에 누운 모터.
    const hoistY = trolleyY - 0.16;
    mesh.material('housing');
    mesh.bevelBox(0.3, 0.2, 0.22, {
      at: [trolleyAt[0], hoistY, trolleyAt[2]],
      rotation: turn,
      bevel: 0.03,
    });
    const motorAt = step([trolleyAt[0], hoistY + 0.01, trolleyAt[2]], lateral, 0.15);
    mesh.lathe(
      [
        [0, -0.12],
        [0.06, -0.12],
        [0.075, -0.1],
        [0.075, 0.1],
        [0.06, 0.12],
        [0, 0.12],
      ],
      {at: motorAt, rotation: {z: Math.PI / 2, y: slew}, segments: 12}
    );

    const hookTop = boomBottom - 0.28;
    const hookY = hookTop - hoist * (hookTop - 0.35);
    mesh.material('metal');
    mesh.cylinder(0.012, 0.012, hookTop - hookY + 0.02, {
      at: [trolleyAt[0], (hookTop + 0.02 + hookY) / 2, trolleyAt[2]],
      segments: 6,
      caps: false,
    });
    mesh.cylinder(0.025, 0.03, 0.04, {
      at: [trolleyAt[0], hookY - 0.14, trolleyAt[2]],
      segments: 8,
    });
    // 갈고리 — 토러스 270° 를 세워 위 한쪽이 열리게 둔다. 붐과 함께 돈다.
    mesh.torus(0.045, 0.017, {
      at: [trolleyAt[0], hookY - 0.2, trolleyAt[2]],
      rotation: {x: Math.PI / 2, y: slew},
      arc: 270,
      segments: 12,
      tubeSegments: 6,
    });
    mesh.material('warning');
    mesh.lathe(
      [
        [0, hookY + 0.005],
        [0.055, hookY],
        [0.08, hookY - 0.03],
        [0.08, hookY - 0.1],
        [0.05, hookY - 0.12],
        [0, hookY - 0.12],
      ],
      {at: [trolleyAt[0], 0, trolleyAt[2]], segments: 12}
    );

    return mesh.finish();
  },
};

export default jibCrane;
