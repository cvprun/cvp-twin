import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 회전 테이블(컨베이어 방향 전환).
 *
 * 라인이 90°·180° 꺾이는 자리에서 짐을 통째로 돌려 보내는 설비다. 각도를
 * `spin`(연속 회전)이 아니라 **`joint`(목표 각)** 로 선언한 이유는 둘이다 —
 * 뷰어의 애니메이션 계층이 `spin` 을 소비하지 않고, 실물 PLC 도 "몇 도로
 * 돌려라"를 보내지 "몇 rpm 으로 돌아라"를 보내지 않는다.
 *
 * 모습은 고정부와 회전부 둘이다. 고정부는 레벨링 발 위의 사각 베이스 프레임 · 페데스탈 ·
 * 선회 베어링과 그 옆의 구동 모터이고, 회전부는 원판 데크 위에 얹힌 짧은 롤러 컨베이어
 * 토막(측판 둘과 롤러)과 이송 방향 화살표다. 회전부는 모두 데크 원 안에 들어가게 잡아,
 * 각도가 바뀌어도 발자국(경계 상자)이 변하지 않는다.
 */
const turntable: ParametricBuilder = {
  id: 'turntable',
  nameKey: 'turntable',
  category: 'conveyor',
  tags: ['turntable', 'transfer', 'rotate', 'conveyor', 'diverter'],
  anim: [{name: 'angle', kind: 'joint'}],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.4,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.8,
      min: 0.3,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    angle: {
      kind: 'number',
      labelKey: 'angle',
      default: 0,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.4);
    const height = num(params.height, 0.8);
    const angle = num(params.angle, 0) * RAD;

    const r = diameter / 2;
    const deckT = 0.06;
    const deckTop = height;
    const deckBottom = height - deckT;
    const ringH = 0.05;
    const ringBottom = deckBottom - ringH;

    const mesh = new MeshBuilder();

    // ── 고정부 ──────────────────────────────────────────────
    // 사각 베이스 프레임 — 모서리가 데크 원 안에 들도록 반변을 0.58r 로 잡는다.
    const s = r * 0.58;
    const tube = Math.min(0.06, r * 0.12);
    const footTop = Math.min(0.05, ringBottom * 0.2);
    const frameY = footTop + tube / 2;
    mesh.material('steel');
    for (const zs of [1, -1]) {
      mesh.box(s * 2 + tube, tube, tube, {at: [0, frameY, zs * s]});
      mesh.box(tube, tube, s * 2 - tube, {at: [zs * s, frameY, 0]});
    }
    mesh.box(s * 2 - tube, tube * 0.8, tube * 0.8, {at: [0, frameY, 0]});
    mesh.box(tube * 0.8, tube * 0.8, s * 2 - tube, {at: [0, frameY, 0]});

    // 페데스탈 — 베이스 위 바닥 플랜지에서 선회 베어링 밑까지 오므라드는 기둥.
    const pedBottom = footTop + tube;
    const pedTop = ringBottom;
    const pedH = pedTop - pedBottom;
    if (pedH > 0.02) {
      const rb = r * 0.4;
      const rt = r * 0.3;
      const fl = Math.min(0.02, pedH * 0.2);
      mesh.lathe(
        [
          [0, 0],
          [rb, 0],
          [rb, fl],
          [rt * 1.05, fl * 1.5],
          [rt, pedH - fl],
          [rt * 1.25, pedH - fl],
          [rt * 1.25, pedH],
          [0, pedH],
        ],
        {at: [0, pedBottom, 0], segments: 20, crease: 30}
      );
    }

    // 선회 베어링 — 데크와 고정부의 경계. 이것이 있어야 "도는 물건"으로 보인다.
    mesh.material('chrome');
    mesh.cylinder(r * 0.72, r * 0.72, ringH, {
      at: [0, ringBottom + ringH / 2, 0],
      segments: 24,
    });

    // 구동부 — 베어링 옆에 선 감속기와 그 밑으로 늘어진 모터. 감속기 피니언이 베어링의
    // 기어 링을 문다.
    const driveX = r * 0.5;
    const gearH = Math.min(0.15, (pedTop - pedBottom) * 0.45);
    if (gearH > 0.06) {
      mesh.material('housing');
      const gearY = ringBottom - gearH / 2 - 0.005;
      const gearW = Math.min(0.16, r * 0.3);
      mesh.bevelBox(gearW, gearH, gearW, {at: [driveX, gearY, 0], bevel: 0.01});
      const motorR = gearW * 0.38;
      const motorLen = Math.max(0, gearY - gearH / 2 - (footTop + tube) - 0.02);
      if (motorLen > 0.06) {
        const motorTop = gearY - gearH / 2;
        mesh.lathe(
          [
            [motorR * 1.08, 0],
            [motorR, -0.01],
            [motorR, -motorLen * 0.8],
          ],
          {at: [driveX, motorTop, 0], segments: 12}
        );
        mesh.lathe(
          [
            [motorR * 0.95, -motorLen * 0.8],
            [motorR * 0.95, -motorLen],
            [0, -motorLen - 0.006],
          ],
          {at: [driveX, motorTop, 0], segments: 12, material: 'steel'}
        );
      }
    }

    // 레벨링 발 — 베이스 네 모서리의 고무 패드와 나사 스터드.
    const corners: [number, number][] = [
      [s, s],
      [-s, s],
      [s, -s],
      [-s, -s],
    ];
    mesh.material('rubber');
    for (const [x, z] of corners) {
      mesh.cylinder(0.035, 0.035, 0.016, {at: [x, 0.008, z], segments: 6});
    }
    if (footTop > 0.02) {
      mesh.material('chrome');
      for (const [x, z] of corners) {
        mesh.cylinder(0.01, 0.01, footTop - 0.016, {
          at: [x, (footTop + 0.016) / 2, z],
          segments: 6,
          caps: false,
        });
      }
    }

    // ── 회전부 ──────────────────────────────────────────────
    // 데크 — 모서리를 깎은 원판. 원판은 돌아도 같은 모양이라 다각형을 각도와 함께 돌리지
    // 않는다 — 돌리면 다각형 꼭짓점이 움직여 발자국이 각도마다 미세하게 달라진다.
    mesh.material('accent');
    const ch = 0.012;
    mesh.lathe(
      [
        [0, 0],
        [r - ch, 0],
        [r, ch],
        [r, deckT - ch],
        [r - ch, deckT],
        [0, deckT],
      ],
      {at: [0, deckBottom, 0], segments: 32, crease: 30}
    );

    // 데크 위 롤러 토막. 국소 X(이송 방향)는 (cos, −sin) 이다. 측판 모서리가 데크 원의
    // 95% 안에 들도록 토막 길이를 정한다.
    const cosA = Math.cos(angle);
    const sinA = Math.sin(angle);
    const local = (x: number, y: number, z: number): Vec3 => [
      cosA * x + sinA * z,
      y,
      -sinA * x + cosA * z,
    ];
    const rollerR = 0.05;
    const sideT = 0.03;
    const half = r * 0.5;
    const sideZ = half + sideT / 2 + 0.004;
    const outerZ = sideZ + sideT / 2;
    const run = Math.sqrt(Math.max(0.01, (r * 0.95) ** 2 - outerZ ** 2));
    const rollerY = deckTop + rollerR;

    mesh.material('frame');
    for (const zs of [1, -1]) {
      mesh.bevelBox(run * 2, rollerR * 2 + 0.02, sideT, {
        at: local(0, deckTop + rollerR + 0.01, zs * sideZ),
        rotation: {y: angle},
        bevel: 0.006,
      });
    }

    // 롤러 축이 이송 방향과 직각이라, 데크가 돌면 이송 방향이 어디를 향하는지 한눈에
    // 읽힌다.
    const rollerCount = Math.max(3, Math.floor((run * 2) / 0.12));
    mesh.material('metal');
    for (let i = 0; i < rollerCount; i++) {
      const x = -run + ((i + 0.5) * run * 2) / rollerCount;
      mesh.cylinder(rollerR * 0.9, rollerR * 0.9, half * 2, {
        at: local(x, rollerY - rollerR * 0.1, 0),
        rotation: {x: Math.PI / 2, y: angle},
        segments: 10,
        caps: false,
      });
    }
    mesh.material('steel');
    for (let i = 0; i < rollerCount; i++) {
      const x = -run + ((i + 0.5) * run * 2) / rollerCount;
      mesh.cylinder(0.008, 0.008, outerZ * 2 + 0.006, {
        at: local(x, rollerY - rollerR * 0.1, 0),
        rotation: {x: Math.PI / 2, y: angle},
        segments: 6,
        caps: false,
      });
    }

    // 이송 방향 표시 — 롤러 토막 앞뒤 데크 위의 노란 화살촉. 각도를 읽는 눈금이다.
    mesh.material('warning');
    const room = r * 0.95 - run;
    const arrow = Math.max(0.04, Math.min(0.16, room * 0.8));
    for (const side of [1, -1]) {
      const x = side * (run + room / 2);
      mesh.extrude(
        [
          [-arrow / 2, -arrow * 0.6],
          [arrow / 2, 0],
          [-arrow / 2, arrow * 0.6],
        ],
        0.006,
        {at: local(x, deckTop + 0.004, 0), rotation: {x: -Math.PI / 2, y: angle}}
      );
    }

    return mesh.finish();
  },
};

export default turntable;
