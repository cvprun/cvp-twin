import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 중력 슈트.
 *
 * 동력이 없다 — 짐이 제 무게로 미끄러져 내려가는 판이라 애니메이션 채널도 없다.
 * 높은 쪽이 −X, 낮은 쪽이 +X 다(컨베이어의 진행 방향 규약과 같게 두어, 라인에
 * 이어 붙일 때 회전을 다시 생각하지 않아도 된다).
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

    const plateT = 0.05;
    const wallH = 0.22;
    const mesh = new MeshBuilder();

    // 미끄럼판 — 위(−X)에서 아래(+X)로 기운다. box 의 Z 회전은 +X 를 들어
    // 올리므로 각도를 음수로 준다.
    mesh.material('metal');
    mesh.box(slope, plateT, width, {
      at: [0, (lowY + highY) / 2, 0],
      rotation: {z: -angle},
    });

    // 측벽 — 짐이 옆으로 튀지 않게. 이것이 없으면 단순한 경사판이다.
    mesh.material('frame');
    for (const z of [width / 2 + 0.02, -(width / 2 + 0.02)]) {
      mesh.box(slope, wallH, 0.04, {
        at: [0, (lowY + highY) / 2 + wallH * 0.4, z],
        rotation: {z: -angle},
      });
    }

    // 지지 다리 — 높은 쪽은 길고 낮은 쪽은 짧다.
    mesh.material('frame');
    for (const [x, deckY] of [
      [-hx + 0.12, highY - (0.12 * drop) / length],
      [hx - 0.12, lowY + (0.12 * drop) / length],
    ] as const) {
      const legH = deckY - 0.06;
      for (const z of [width / 2, -width / 2]) {
        mesh.box(0.07, legH, 0.07, {at: [x, legH / 2, z]});
      }
      mesh.box(0.07, 0.06, width, {at: [x, legH * 0.4, 0]});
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
