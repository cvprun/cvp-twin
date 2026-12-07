import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 중력 슈트.
 *
 * 동력이 없다 — 짐이 제 무게로 미끄러져 내려가는 판이라 애니메이션 채널도 없다.
 * 높은 쪽이 −X, 낮은 쪽이 +X 다(컨베이어의 진행 방향 규약과 같게 두어, 라인에
 * 이어 붙일 때 회전을 다시 생각하지 않아도 된다).
 *
 * 모습은 연마한 스테인리스 미끄럼판과 얇은 판금 측벽이다. 측벽 윗단은 말아 올린 테두리로
 * 마감하고 바깥면에 보강 리브를 세운다. 높은 쪽 끝은 뒷판이 막고, 낮은 쪽 끝의 노란 립이
 * 짐을 다음 설비로 넘긴다. 다리는 X 자 버팀과 고무 패드 위에 선다.
 */
const chute: ParametricBuilder = {
  id: 'chute',
  nameKey: 'chute',
  category: 'conveyor',
  tags: ['chute', 'gravity', 'slide', 'transfer'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 2.4,
      min: 0.8,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    drop: {
      kind: 'number',
      labelKey: 'drop',
      default: 0.9,
      min: 0.2,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.2,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 2.4);
    const drop = num(params.drop, 0.9);
    const width = num(params.width, 0.6);

    const hx = length / 2;
    // 낮은 쪽 끝을 받는 높이. 짐을 받는 자리가 바닥이면 슈트가 아니라 경사로다.
    const lowY = 0.45;
    const highY = lowY + drop;
    const angle = Math.atan2(drop, length);
    const slope = Math.hypot(length, drop);
    const midY = (lowY + highY) / 2;
    // 경사를 따라 내려가는 단위 벡터와, 판에 수직인 위쪽 단위 벡터.
    const along = [Math.cos(angle), -Math.sin(angle)];
    const up = [Math.sin(angle), Math.cos(angle)];
    /** 판 중심에서 경사를 따라 s, 판 수직으로 n 만큼 간 점. */
    const onPlate = (s: number, n: number, z: number): Vec3 => [
      along[0] * s + up[0] * n,
      midY + along[1] * s + up[1] * n,
      z,
    ];

    const plateT = 0.05;
    const wallH = 0.22;
    const sheet = 0.006;
    const wallZ = width / 2 + 0.003 + sheet / 2;
    const tilt = {z: -angle};
    const mesh = new MeshBuilder();

    // 미끄럼판 — 위(−X)에서 아래(+X)로 기운다. box 의 Z 회전은 +X 를 들어
    // 올리므로 각도를 음수로 준다. 짐이 닿는 면이라 연마한 스테인리스로 둔다.
    mesh.material('chrome');
    mesh.box(slope, plateT, width, {at: [0, midY, 0], rotation: tilt});

    // 측벽 — 짐이 옆으로 튀지 않게. 얇은 판금이라 바깥 리브가 받친다. 이것이 없으면
    // 단순한 경사판이다.
    const wallN = wallH * 0.4;
    mesh.material('metal');
    for (const zs of [1, -1]) {
      mesh.box(slope, wallH, sheet, {
        at: onPlate(0, wallN, zs * wallZ),
        rotation: tilt,
      });
    }
    // 뒷판 — 높은 쪽 끝을 막아, 위에서 떨어진 짐이 뒤로 넘어가지 않게 한다. 판 밑으로도
    // 조금 내려 판 끝의 단면을 덮는다.
    const backLow = -0.06;
    const backHigh = wallN + wallH / 2;
    mesh.box(sheet * 2, backHigh - backLow, width + sheet * 2, {
      at: onPlate(-slope / 2 + sheet, (backHigh + backLow) / 2, 0),
      rotation: tilt,
    });
    // 보강 리브 — 측벽 바깥면에 판에 수직으로 선다. 측벽보다 짙게 칠해 판금 면이 칸으로
    // 나뉘어 읽히게 한다.
    mesh.material('frame');
    const ribs = Math.max(2, Math.round(slope / 0.8));
    const ribZ = width / 2 + 0.003 + sheet + 0.0155;
    for (let i = 0; i < ribs; i++) {
      const s = -slope / 2 + (slope * (i + 0.5)) / ribs;
      for (const zs of [1, -1]) {
        mesh.box(0.035, wallH * 0.85, 0.031, {
          at: onPlate(s, wallN - wallH * 0.05, zs * ribZ),
          rotation: tilt,
        });
      }
    }

    // 말아 올린 테두리 — 측벽 윗단의 둥근 봉. 날 선 판 끝이 손을 베지 않게 하는 마감이다.
    mesh.material('chrome');
    const rimN = wallN + wallH / 2;
    for (const zs of [1, -1]) {
      mesh.cylinderBetween(
        onPlate(-slope / 2, rimN, zs * wallZ),
        onPlate(slope / 2, rimN, zs * wallZ),
        0.011,
        {segments: 8, caps: false}
      );
    }

    // 지지 다리 — 높은 쪽은 길고 낮은 쪽은 짧다. 판 밑의 받침 보가 두 다리를 묶고,
    // 다리 사이를 X 자 버팀이 잡는다.
    const legZ = width / 2 - 0.01;
    const legs = [
      [-hx + 0.12, highY - (0.12 * drop) / length],
      [hx - 0.12, lowY + (0.12 * drop) / length],
    ] as const;
    mesh.material('frame');
    // 받침 보는 판 밑면에 닿는다(기운 판의 밑면은 중심보다 두께/2 / cos 만큼 낮다).
    const under = plateT / 2 / Math.cos(angle);
    for (const [x, deckY] of legs) {
      const bearerY = deckY - under - 0.025;
      const legH = bearerY - 0.025 - 0.02;
      for (const zs of [1, -1]) {
        mesh.box(0.06, legH, 0.06, {at: [x, 0.02 + legH / 2, zs * legZ]});
      }
      // 판 밑 받침 보와 아래 가로대.
      mesh.box(0.08, 0.05, legZ * 2 + 0.06, {at: [x, bearerY, 0]});
      mesh.box(0.05, 0.04, legZ * 2, {at: [x, 0.02 + legH * 0.3, 0]});
      if (legH > 0.7) {
        for (const zs of [1, -1]) {
          mesh.beam(
            [x, 0.02 + legH * 0.3 + 0.02, zs * (legZ - 0.03)],
            [x, bearerY - 0.03, -zs * (legZ - 0.03)],
            0.025
          );
        }
      }
    }
    // 긴 슈트는 두 다리 사이를 경사 보로 잇는다 — 판 밑이 비어 보이지 않게.
    if (length > 1.6) {
      const [[x0, y0], [x1, y1]] = legs;
      for (const zs of [1, -1]) {
        mesh.beam(
          [x0, y0 - under - 0.07, zs * legZ],
          [x1, y1 - under - 0.07, zs * legZ],
          0.04
        );
      }
    }
    mesh.material('rubber');
    for (const [x] of legs) {
      for (const zs of [1, -1]) {
        mesh.cylinder(0.04, 0.04, 0.02, {at: [x, 0.01, zs * legZ], segments: 6});
      }
    }

    // 아래 끝의 받침 립 — 짐이 여기서 다음 설비로 넘어간다.
    mesh.material('warning');
    mesh.box(0.16, 0.05, width + 0.04, {
      at: [hx + 0.06, lowY - 0.03, 0],
      rotation: {z: -angle * 0.4},
    });

    return mesh.finish();
  },
};

export default chute;
