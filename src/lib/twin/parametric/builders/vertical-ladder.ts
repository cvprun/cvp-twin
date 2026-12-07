import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 수직 고정 사다리(등받이 케이지 포함).
 *
 * 탱크·중2층·굴뚝에 붙는 점검 사다리다. stair-flight(경사 계단)와 달리
 * 수직이라 발자국이 거의 없고, 대신 **케이지 후프**가 실제로 자리를 차지한다 —
 * 2 m 를 넘는 사다리에 케이지가 의무라, 그 반지름이 벽에서 띄워야 하는 거리다.
 */
const verticalLadder: ParametricBuilder = {
  id: 'vertical-ladder',
  nameKey: 'verticalLadder',
  category: 'infrastructure',
  tags: ['ladder', 'access', 'cage', 'maintenance', 'safety'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 4,
      min: 1.5,
      max: 15,
      step: 0.5,
      unit: 'm',
    },
    caged: {kind: 'boolean', labelKey: 'caged', default: true},
  },
  build(params: ParamValues) {
    const height = num(params.height, 4);
    const caged = bool(params.caged, true);

    const railGap = 0.44;
    const railT = 0.04;
    const rungPitch = 0.3;
    // 케이지는 바닥에서 2.2 m 위부터 시작한다(그 아래는 손이 닿아 필요 없다).
    const cageFrom = 2.2;
    const cageR = 0.38;

    const mesh = new MeshBuilder();

    // 레일 두 줄 — 사다리의 척추.
    mesh.material('metal');
    for (const dz of [railGap / 2, -railGap / 2]) {
      mesh.box(railT, height, railT * 1.6, {at: [0, height / 2, dz]});
    }

    // 벽 고정 브래킷 — 사다리가 무엇에 붙는지 보여 준다.
    mesh.material('frame');
    const brackets = Math.max(2, Math.round(height / 1.8));
    for (let i = 0; i < brackets; i++) {
      const y = 0.3 + (i * (height - 0.6)) / Math.max(1, brackets - 1);
      for (const dz of [railGap / 2, -railGap / 2]) {
        mesh.box(0.22, 0.05, 0.05, {at: [-0.13, y, dz]});
      }
    }

    // 가로대.
    mesh.material('metal');
    const rungs = Math.max(2, Math.floor((height - 0.3) / rungPitch));
    for (let i = 0; i < rungs; i++) {
      const y = 0.3 + i * rungPitch;
      mesh.cylinder(0.016, 0.016, railGap, {
        at: [0, y, 0],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
    }

    if (caged && height > cageFrom + 0.6) {
      // 후프 — 반원보다 조금 넘게 감싼다. 사람이 드나드는 뒤쪽(−X)은 열려 있다.
      mesh.material('frame');
      const hoops = Math.max(2, Math.round((height - cageFrom) / 0.75));
      for (let i = 0; i < hoops; i++) {
        const y = cageFrom + (i * (height - cageFrom)) / Math.max(1, hoops - 1);
        mesh.arcBand(cageR - 0.03, cageR, 0.05, 240, {
          at: [0, y, 0],
          rotation: {x: Math.PI / 2, y: -Math.PI / 3},
          segments: 16,
        });
      }
      // 세로 스트랩 — 후프를 잇는다. 다섯 줄이 규격상의 최소다.
      for (let i = 0; i < 5; i++) {
        const a = -Math.PI / 3 + (i / 4) * ((240 * Math.PI) / 180);
        mesh.box(0.05, height - cageFrom, 0.04, {
          at: [
            Math.cos(a) * (cageR - 0.015),
            (cageFrom + height) / 2,
            Math.sin(a) * (cageR - 0.015),
          ],
          rotation: {y: -a},
        });
      }
    }

    // 상단 손잡이 — 사다리 끝에서 올라설 때 잡는 부분. 규격상 발판보다 1 m 더
    // 올라오므로, 이게 없으면 사다리가 도착점에서 뚝 끊겨 보인다.
    mesh.material('warning');
    for (const dz of [railGap / 2, -railGap / 2]) {
      mesh.box(railT, 0.9, railT * 1.6, {at: [0, height + 0.45, dz]});
    }
    mesh.cylinder(0.02, 0.02, railGap, {
      at: [0, height + 0.9, 0],
      rotation: {x: Math.PI / 2},
      segments: 8,
    });

    return mesh.finish();
  },
};

export default verticalLadder;
