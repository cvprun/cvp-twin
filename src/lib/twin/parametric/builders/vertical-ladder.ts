import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 수직 고정 사다리(등받이 케이지 포함).
 *
 * 탱크·중2층·굴뚝에 붙는 점검 사다리다. stair-flight(경사 계단)와 달리
 * 수직이라 발자국이 거의 없고, 대신 **케이지 후프**가 실제로 자리를 차지한다 —
 * 2 m 를 넘는 사다리에 케이지가 의무라, 그 반지름이 벽에서 띄워야 하는 거리다.
 *
 * 벽은 −X 쪽이고 사람은 +X 쪽에서 오른다. 후프는 수평 고리라 오르는 사람의 등 뒤(+X)를 감싸고, 벽 쪽은
 * 사다리 기둥에 물린 채 열려 있다. 상단의 기둥 연장부는 벽 쪽으로 꺾여(구스넥) 올라선 사람이 잡고 걸어
 * 들어가게 한다.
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
    // 후프 중심을 사다리에서 +X 로 띄운다. 기둥(z = ±0.22)이 원 안쪽에 들어와 후프 끝을 기둥에 짧은 탭으로 잇는다.
    const cageR = 0.345;
    const cageX = 0.19;
    const cageSweep = 260;
    const wallX = -0.24;

    const mesh = new MeshBuilder();

    // 기둥(스타일) 두 줄 — 사다리의 척추. 밑동에 받침판을 댄다.
    mesh.material('metal');
    for (const dz of [railGap / 2, -railGap / 2]) {
      mesh.box(railT, height, railT * 1.6, {at: [0, height / 2, dz]});
      mesh.box(0.07, 0.012, railT * 1.6, {at: [-0.015, 0.006, dz], material: 'steel'});
    }

    // 벽 고정 브래킷 — 사다리가 무엇에 붙는지 보여 준다. 벽에 닿는 앵커판과 볼트까지 그려야 허공에서 끊긴 팔로
    // 보이지 않는다.
    mesh.material('steel');
    const brackets = Math.max(2, Math.round(height / 1.8));
    for (let i = 0; i < brackets; i++) {
      const y = 0.3 + (i * (height - 0.6)) / Math.max(1, brackets - 1);
      for (const dz of [railGap / 2, -railGap / 2]) {
        mesh.box(0.2, 0.05, 0.012, {at: [-0.12, y, dz]});
        mesh.box(0.012, 0.14, 0.06, {at: [wallX + 0.006, y, dz]});
        mesh.cylinder(0.01, 0.01, 0.02, {
          at: [wallX + 0.02, y + 0.045, dz],
          rotation: {z: Math.PI / 2},
          segments: 6,
          material: 'metal',
        });
      }
    }

    // 가로대(발판봉). 끝이 기둥 안에 묻히므로 뚜껑을 그리지 않는다.
    mesh.material('metal');
    const rungs = Math.max(2, Math.floor((height - 0.3) / rungPitch));
    for (let i = 0; i < rungs; i++) {
      const y = 0.3 + i * rungPitch;
      mesh.cylinder(0.016, 0.016, railGap, {
        at: [0, y, 0],
        rotation: {x: Math.PI / 2},
        segments: 8,
        caps: false,
      });
    }

    if (caged && height > cageFrom + 0.6) {
      // 후프 — 오르는 사람의 등 뒤를 감싸는 수평 고리. 벽 쪽(−X)은 사다리 기둥에서 끊긴다.
      mesh.material('frame');
      const hoops = Math.max(2, Math.round((height - cageFrom) / 0.75));
      const startAngle = ((180 - cageSweep / 2) * Math.PI) / 180;
      const endPoint = (sign: number): [number, number] => [
        cageX + Math.cos(Math.PI - startAngle) * cageR,
        sign * Math.sin(Math.PI - startAngle) * cageR,
      ];
      for (let i = 0; i < hoops; i++) {
        const y = cageFrom + (i * (height - cageFrom)) / Math.max(1, hoops - 1) - 0.025;
        mesh.arcBand(cageR - 0.01, cageR, 0.05, cageSweep, {
          at: [cageX, y, 0],
          rotation: {y: (cageSweep / 2) * (Math.PI / 180)},
          segments: 14,
        });
        // 후프 끝과 기둥을 잇는 탭.
        for (const sign of [1, -1]) {
          const [ex, ez] = endPoint(sign);
          mesh.beam([ex, y, ez], [railT / 2, y, (sign * railGap) / 2], 0.05, {
            depth: 0.01,
          });
        }
      }
      // 세로 스트랩 — 후프 안쪽을 따라 잇는다. 다섯 줄이 규격상의 최소다.
      const strapLength = height - cageFrom;
      for (let i = 0; i < 5; i++) {
        const a = ((-cageSweep / 2 + 20 + (i * (cageSweep - 40)) / 4) * Math.PI) / 180;
        const r = cageR - 0.016;
        mesh.box(0.006, strapLength, 0.045, {
          at: [cageX + Math.cos(a) * r, cageFrom + strapLength / 2, Math.sin(a) * r],
          rotation: {y: -a},
        });
      }
    }

    // 상단 연장부 — 기둥이 발판보다 1 m 더 올라와 벽 쪽으로 꺾인다(구스넥). 이게 없으면 사다리가 도착점에서
    // 뚝 끊겨 보이고, 올라선 사람이 잡을 데가 없다.
    mesh.material('warning');
    const bend = 0.15;
    const straight = 0.75;
    const tube = 0.02;
    for (const dz of [railGap / 2, -railGap / 2]) {
      mesh.cylinder(tube, tube, straight, {
        at: [0, height + straight / 2, dz],
        segments: 8,
        caps: false,
      });
      mesh.torus(bend, tube, {
        at: [-bend, height + straight, dz],
        rotation: {x: -Math.PI / 2},
        arc: 90,
        segments: 6,
        tubeSegments: 8,
      });
      mesh.cylinder(tube, tube, -bend - wallX - 0.012, {
        at: [(-bend + wallX + 0.012) / 2, height + straight + bend, dz],
        rotation: {z: Math.PI / 2},
        segments: 8,
        caps: false,
      });
      mesh.box(0.012, 0.1, 0.06, {
        at: [wallX + 0.006, height + straight + bend, dz],
        material: 'steel',
      });
    }

    return mesh.finish();
  },
};

export default verticalLadder;
