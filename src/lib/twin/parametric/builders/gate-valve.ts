import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  boltCircle,
  flange,
  handwheel,
  pipeSegments,
} from '@/lib/twin/parametric/builders/pipe-parts';
import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';

const ACTUATORS = ['handwheel', 'gearbox', 'motor'] as const;

/**
 * 밸브 스테이션(OS&Y 게이트 밸브).
 *
 * 관은 +X, 밸브는 그 가운데 선다. **개도가 스템 길이로 드러나는 것**이 이 밸브의
 * 존재 이유다 — 현장에서 밸브가 열렸는지 닫혔는지는 요크 위로 나온 스템 길이로
 * 읽지, 핸들 각도로 읽지 않는다. 그래서 핸들은 제자리에 있고 스템이 오르내린다.
 */
const gateValve: ParametricBuilder = {
  id: 'gate-valve',
  nameKey: 'gateValve',
  category: 'infrastructure',
  tags: ['pipe', 'valve', 'process', 'plant', 'utility'],
  anim: [{name: 'open', kind: 'lift'}],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.2,
      min: 0.05,
      max: 1,
      step: 0.01,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1.2,
      min: 0.3,
      max: 6,
      step: 0.1,
      unit: 'm',
    },
    open: {kind: 'number', labelKey: 'open', default: 0.5, min: 0, max: 1, step: 0.01},
    actuator: {
      kind: 'enum',
      labelKey: 'actuator',
      default: 'handwheel',
      options: ACTUATORS,
    },
    stand: {kind: 'boolean', labelKey: 'stand', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 0.2);
    const elevation = num(params.elevation, 1.2);
    const open = Math.min(1, Math.max(0, num(params.open, 0.5)));
    const actuator = pick(params.actuator, ACTUATORS, 'handwheel');
    const stand = bool(params.stand, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const bodyR = r * 1.8;
    const bodyH = r * 3.4;
    // 몸통이 관보다 굵으므로 바닥 여유도 몸통으로 잰다.
    const axisY = Math.max(elevation, bodyH * 0.5 + 0.12);
    const run = Math.max(1, diameter * 7);
    const segments = pipeSegments(r);

    // 몸통 플랜지 면(바깥을 본다)과 배관 쪽 플랜지 — 둘을 가스켓 하나 두고 맞댄다.
    const faceX = bodyR + r * 0.2;
    const gasket = Math.max(0.003, r * 0.04);
    const faceR = r * 1.6 + 0.01;
    const thick = Math.max(0.012, r * 0.3);
    const boltRing = r + (faceR - r) * 0.72;
    const boltSize = Math.max(0.008, (faceR - r) * 0.26);
    const bolts = r < 0.05 ? 4 : r < 0.2 ? 8 : 12;

    // 관통 배관 — 가운데는 몸통이 가린다. 끝이 뚫린 중공관이라 이어질 배관의 자리로 읽힌다.
    mesh.material('metal');
    mesh.arcBand(Math.max(0, r - Math.max(0.002, r * 0.14)), r, run, 360, {
      at: [0, axisY, 0],
      rotation: {z: Math.PI / 2},
      segments,
    });
    for (const sign of [1, -1]) {
      flange(mesh, {
        at: [sign * (faceX + gasket), axisY, 0],
        axis: sign > 0 ? '-x' : 'x',
        pipeR: r,
        faceR,
        thick,
        hub: thick * 1.4,
        raisedFace: false,
        segments,
      });
    }

    // 몸통 — 쐐기(게이트)가 오르내리는 납작한 주물 + 양쪽 목 + 몸통 플랜지. 몸통은 축이 Y 인
    // 회전체 하나, 목과 플랜지는 축이 X 인 회전체 하나로 그린다.
    mesh.material('steel');
    mesh.lathe(
      [
        [0, -bodyH * 0.5],
        [bodyR * 0.55, -bodyH * 0.5],
        [bodyR * 0.86, -bodyH * 0.36],
        [bodyR, -bodyH * 0.1],
        [bodyR, bodyH * 0.18],
        [bodyR * 0.84, bodyH * 0.42],
        [bodyR * 0.8, bodyH * 0.5],
      ],
      {at: [0, axisY, 0], segments: Math.max(16, segments), crease: 50}
    );
    for (const sign of [1, -1]) {
      mesh.lathe(
        [
          [r * 1.18, 0],
          [r * 1.3, faceX - thick],
          [faceR, faceX - thick],
          [faceR, faceX],
          [0, faceX],
        ],
        {rotation: {z: -sign * (Math.PI / 2)}, at: [0, axisY, 0], segments, crease: 30}
      );
    }

    // 보닛 — 몸통 위 플랜지 이음(볼트 원) + 스터핑 박스. 요크는 고정 구조라 개도와 무관하게 제자리다.
    const bonnetY = axisY + bodyH * 0.5;
    const bonnetFlangeR = bodyR * 0.95;
    const bonnetFlangeT = Math.max(0.012, r * 0.22);
    mesh.cylinder(bonnetFlangeR, bonnetFlangeR, bonnetFlangeT * 2, {
      at: [0, bonnetY + bonnetFlangeT, 0],
      segments: Math.max(16, segments),
    });
    mesh.lathe(
      [
        [bodyR * 0.72, bonnetY + bonnetFlangeT * 2],
        [bodyR * 0.6, bonnetY + r * 0.6],
        [bodyR * 0.42, bonnetY + r * 0.9],
        [r * 0.34, bonnetY + r * 0.9],
        [r * 0.34, bonnetY + r * 1.15],
        [0, bonnetY + r * 1.15],
      ],
      {segments: 14, crease: 40}
    );
    const travel = diameter * 1.3 + 0.08;
    const yokeTop = bonnetY + r * 0.9 + travel + 0.06;
    // 요크 — 보닛에서 갈라져 올라가 요크 너트를 받치는 두 팔. 사각 봉 둘을 비스듬히 세운다.
    const armW = Math.max(0.012, r * 0.26);
    for (const sign of [1, -1]) {
      mesh.beam(
        [sign * bodyR * 0.5, bonnetY + r * 0.7, 0],
        [sign * bodyR * 0.62, yokeTop - r * 0.1, 0],
        armW,
        {depth: armW * 1.3}
      );
    }
    mesh.bevelBox(bodyR * 1.7, r * 0.3, bodyR * 0.62, {
      at: [0, yokeTop, 0],
      bevel: r * 0.06,
    });
    mesh.cylinder(r * 0.36, r * 0.4, r * 0.5, {
      at: [0, yokeTop + r * 0.1, 0],
      segments: 12,
    });

    // 볼트 — 몸통 플랜지 쌍을 꿰는 스터드와 보닛 이음의 볼트 원.
    mesh.material('metal');
    const through = 2 * (thick + boltSize * 0.9) + gasket + boltSize * 0.6;
    for (const sign of [1, -1]) {
      boltCircle(mesh, {
        at: [sign * (faceX + gasket / 2 + through / 2), axisY, 0],
        axis: sign > 0 ? 'x' : '-x',
        radius: boltRing,
        count: bolts,
        size: boltSize,
        seat: 0,
        stud: through - boltSize * 0.9,
      });
    }
    boltCircle(mesh, {
      at: [0, bonnetY + bonnetFlangeT * 2 + boltSize, 0],
      axis: 'y',
      radius: bonnetFlangeR - boltSize * 1.1,
      count: 8,
      size: boltSize * 0.9,
      seat: 0,
      stud: bonnetFlangeT * 2,
    });

    // 스템 — 개도만큼 요크 위로 솟는다. 끝의 노란 인디케이터가 눈금이다.
    const stemTop = yokeTop + 0.05 + open * travel;
    mesh.material('chrome');
    mesh.cylinder(r * 0.16, r * 0.16, stemTop - bonnetY, {
      at: [0, (stemTop + bonnetY) / 2, 0],
      segments: 10,
    });
    mesh.material('warning');
    mesh.cylinder(r * 0.26, r * 0.26, r * 0.22, {
      at: [0, stemTop, 0],
      segments: 10,
    });

    const wheelR = Math.max(0.12, bodyR * 1.5);
    const rim = Math.max(0.008, wheelR * 0.07);
    if (actuator === 'handwheel') {
      // 핸들은 요크 너트에 얹혀 제자리에서 돈다. 신호 적색 림 + 스포크 셋.
      mesh.material('signal');
      handwheel(mesh, {
        at: [0, yokeTop + r * 0.4, 0],
        axis: 'y',
        radius: wheelR - rim,
        rim,
        spokes: 3,
        material: 'signal',
      });
    } else if (actuator === 'gearbox') {
      // 감속 기어박스 — 큰 밸브는 손으로 못 돌린다. 옆으로 선 작은 핸들이 표식.
      const boxY = yokeTop + bodyR * 0.6;
      mesh.material('steel');
      mesh.bevelBox(bodyR * 1.6, bodyR * 1.2, bodyR * 1.1, {
        at: [0, boxY, 0],
        bevel: bodyR * 0.08,
      });
      mesh.cylinder(bodyR * 0.62, bodyR * 0.62, bodyR * 0.2, {
        at: [0, boxY + bodyR * 0.68, 0],
        segments: 16,
      });
      mesh.material('chrome');
      mesh.cylinder(r * 0.12, r * 0.12, wheelR * 0.72, {
        at: [0, boxY, bodyR * 0.55 + wheelR * 0.36],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
      handwheel(mesh, {
        at: [0, boxY, bodyR * 0.55 + wheelR * 0.72 - r * 0.08],
        axis: 'z',
        radius: wheelR * 0.66,
        rim: Math.max(0.006, wheelR * 0.055),
        spokes: 3,
        material: 'signal',
      });
    } else {
      // 전동 액추에이터(MOV) — 기어 하우징 + 모터(냉각 핀) + 로컬 조작함 + 비상 수동 핸들.
      const headY = yokeTop + bodyR * 0.55;
      mesh.material('accent');
      mesh.bevelBox(bodyR * 1.5, bodyR * 1.1, bodyR * 1.2, {
        at: [0, headY, 0],
        bevel: bodyR * 0.1,
      });
      mesh.lathe(
        [
          [0, bodyR * 0.75],
          [bodyR * 0.42, bodyR * 0.75],
          [bodyR * 0.5, bodyR * 0.85],
          [bodyR * 0.5, bodyR * 1.75],
          [bodyR * 0.4, bodyR * 1.9],
          [0, bodyR * 1.9],
        ],
        {at: [0, headY, 0], rotation: {z: -Math.PI / 2}, segments: 14, crease: 40}
      );
      mesh.material('steel');
      // 냉각 핀 — 모터를 가로지르는 얇은 판 넷이 둘레에 핀 여덟 장으로 삐져나온다.
      for (let i = 0; i < 4; i++) {
        mesh.box(bodyR * 0.8, bodyR * 1.12, bodyR * 0.035, {
          at: [bodyR * 1.3, headY, 0],
          rotation: {x: (i * Math.PI) / 4 + Math.PI / 8},
        });
      }
      mesh.material('housing');
      mesh.bevelBox(bodyR * 0.5, bodyR * 0.7, bodyR * 0.6, {
        at: [-bodyR * 0.9, yokeTop + bodyR * 0.5, 0],
        bevel: bodyR * 0.05,
      });
      mesh.material('led');
      mesh.box(bodyR * 0.08, bodyR * 0.08, bodyR * 0.03, {
        at: [-bodyR * 0.95, yokeTop + bodyR * 0.68, bodyR * 0.3 + bodyR * 0.012],
      });
      mesh.material('signal');
      mesh.cylinder(bodyR * 0.07, bodyR * 0.07, bodyR * 0.06, {
        at: [-bodyR * 0.82, yokeTop + bodyR * 0.68, bodyR * 0.32],
        rotation: {x: Math.PI / 2},
        segments: 8,
      });
      handwheel(mesh, {
        at: [0, headY, bodyR * 0.6 + rim * 2.5],
        axis: 'z',
        radius: bodyR * 0.45,
        rim: Math.max(0.005, rim * 0.7),
        spokes: 3,
        material: 'signal',
      });
    }

    if (stand) {
      // 지지대 — 밸브 무게는 배관이 아니라 이쪽이 받는다. 몸통 바닥을 받침판이 받는다.
      const seat = axisY - bodyH * 0.5;
      const postR = Math.max(0.05, bodyR * 0.3);
      mesh.material('frame');
      mesh.cylinder(postR, postR, seat - 0.03, {
        at: [0, 0.03 + (seat - 0.03) / 2, 0],
        segments: 12,
        caps: false,
      });
      mesh.material('metal');
      mesh.box(bodyR * 1.1, 0.02, bodyR * 1.1, {at: [0, seat - 0.01, 0]});
      mesh.box(bodyR * 2, 0.03, bodyR * 2, {at: [0, 0.015, 0]});
      for (const sx of [1, -1]) {
        for (const sz of [1, -1]) {
          mesh.box(0.03, 0.03, 0.03, {
            at: [sx * bodyR * 0.75, 0.045, sz * bodyR * 0.75],
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default gateValve;
