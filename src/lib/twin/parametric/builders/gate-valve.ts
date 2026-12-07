import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num, pick} from '@/lib/twin/parametric/builders/shared';
import {ringSegments, tube} from '@/lib/twin/parametric/builders/vessel';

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
    const segments = ringSegments(r);

    // 관통 배관 — 가운데는 몸통이 가린다.
    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length: run, radius: r, wall: r * 0.14, segments});

    // 몸통과 양쪽 플랜지.
    mesh.material('accent');
    mesh.cylinder(bodyR * 0.82, bodyR, bodyH, {
      at: [0, axisY, 0],
      segments: Math.max(12, segments - 4),
    });
    mesh.material('metal');
    for (const sign of [1, -1]) {
      mesh.cylinder(r * 1.6, r * 1.6, r * 0.3, {
        at: [sign * (bodyR + r * 0.2), axisY, 0],
        rotation: {z: Math.PI / 2},
        segments,
      });
    }

    // 보닛 + 요크 — 요크는 고정 구조라 개도와 무관하게 제자리다.
    const bonnetY = axisY + bodyH * 0.5;
    mesh.material('accent');
    mesh.cylinder(bodyR * 0.6, bodyR * 0.9, r * 0.9, {
      at: [0, bonnetY + r * 0.45, 0],
      segments: Math.max(10, segments - 6),
    });
    const travel = diameter * 1.3 + 0.08;
    const yokeTop = bonnetY + r * 0.9 + travel + 0.06;
    mesh.material('frame');
    for (const sign of [1, -1]) {
      mesh.box(r * 0.28, yokeTop - bonnetY, r * 0.28, {
        at: [sign * bodyR * 0.62, (yokeTop + bonnetY) / 2, 0],
      });
    }
    mesh.box(bodyR * 1.7, r * 0.3, bodyR * 0.9, {at: [0, yokeTop, 0]});

    // 스템 — 개도만큼 요크 위로 솟는다. 끝의 노란 인디케이터가 눈금이다.
    const stemTop = yokeTop + 0.05 + open * travel;
    mesh.material('metal');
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
    if (actuator === 'handwheel') {
      // 핸들은 요크에 얹혀 제자리에서 돈다. 림 + 스포크 넷.
      mesh.material('frame');
      mesh.arcBand(wheelR * 0.86, wheelR, r * 0.22, 360, {
        at: [0, yokeTop + r * 0.4, 0],
        segments: 20,
      });
      for (let i = 0; i < 4; i++) {
        const a = (i / 4) * Math.PI;
        mesh.box(wheelR * 1.72, r * 0.12, r * 0.16, {
          at: [0, yokeTop + r * 0.4, 0],
          rotation: {y: a},
        });
      }
    } else if (actuator === 'gearbox') {
      // 감속 기어박스 — 큰 밸브는 손으로 못 돌린다. 옆으로 선 작은 핸들이 표식.
      mesh.material('frame');
      mesh.box(bodyR * 1.6, bodyR * 1.2, bodyR * 1.1, {
        at: [0, yokeTop + bodyR * 0.6, 0],
      });
      mesh.material('metal');
      mesh.arcBand(wheelR * 0.6, wheelR * 0.72, r * 0.16, 360, {
        at: [0, yokeTop + bodyR * 0.6, bodyR * 0.55 + wheelR * 0.72],
        rotation: {x: Math.PI / 2},
        segments: 16,
      });
    } else {
      // 전동 액추에이터(MOV) — 모터 + 기어 하우징 + 로컬 조작함.
      mesh.material('accent');
      mesh.box(bodyR * 1.5, bodyR * 1.1, bodyR * 1.2, {
        at: [0, yokeTop + bodyR * 0.55, 0],
      });
      mesh.material('metal');
      mesh.cylinder(bodyR * 0.5, bodyR * 0.5, bodyR * 1.4, {
        at: [bodyR * 1.2, yokeTop + bodyR * 0.55, 0],
        rotation: {z: Math.PI / 2},
        segments: 14,
      });
      mesh.material('frame');
      mesh.box(bodyR * 0.5, bodyR * 0.7, bodyR * 0.6, {
        at: [-bodyR * 0.9, yokeTop + bodyR * 0.5, 0],
      });
    }

    if (stand) {
      // 지지대 — 밸브 무게는 배관이 아니라 이쪽이 받는다.
      const postTop = axisY - bodyH * 0.35;
      mesh.material('frame');
      mesh.box(Math.max(0.1, bodyR * 0.6), postTop, Math.max(0.1, bodyR * 0.6), {
        at: [0, postTop / 2, 0],
      });
      mesh.material('metal');
      mesh.box(bodyR * 2, 0.03, bodyR * 2, {at: [0, 0.015, 0]});
    }

    return mesh.finish();
  },
};

export default gateValve;
