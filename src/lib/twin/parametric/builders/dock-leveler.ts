import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 도크 레벨러.
 *
 * 창고 바닥과 트럭 적재함 바닥의 높이 차를 메우는 경첩 램프다. +X 가 트럭 쪽,
 * −X 가 창고 안쪽이고, 힌지는 창고 쪽 끝에 있다 — 그래서 램프를 들면 바깥
 * 끝이 올라간다.
 *
 * **피트 매립형이 아니라 도크 면 장착형(EOD)** 으로 만든다. 씬의 좌표 규약은
 * "설비는 y = 0 위"라 바닥에 파인 자리를 표현할 방법이 없는데, 피트를 파 내려
 * 그리면 에디터의 바닥 앉히기·스냅이 전부 어긋난다. EOD 는 실제로 팔리는
 * 제품군이고, 얕은 프레임 위에 힌지가 앉는 형상이 그 사실을 그대로 보여 준다.
 */
const dockLeveler: ParametricBuilder = {
  id: 'dock-leveler',
  nameKey: 'dockLeveler',
  category: 'infrastructure',
  tags: ['dock', 'leveler', 'ramp', 'loading', 'warehouse'],
  anim: [{name: 'ramp', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 1.5,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 2.5,
      min: 1.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    ramp: {
      kind: 'number',
      labelKey: 'ramp',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 2);
    const length = num(params.length, 2.5);
    const ramp = Math.min(1, Math.max(0, num(params.ramp, 0)));

    const hx = length / 2;
    const hz = width / 2;
    // 힌지가 앉는 프레임 높이. 도크 면에 볼트로 붙는 부분이다.
    const frameH = 0.16;
    const deckT = 0.06;
    // 최대 상승각은 실물 규격에서 12.5 % 남짓이다. 그보다 세우면 지게차가
    // 못 올라가고, 화면에서도 램프가 아니라 벽처럼 보인다.
    const maxRise = length * 0.16;
    const rise = ramp * maxRise;
    const angle = Math.atan2(rise, length);
    const deckLen = Math.hypot(length, rise);

    const mesh = new MeshBuilder();

    // 도크 면에 붙는 프레임 — 힌지를 받치고 양옆을 감싼다.
    mesh.material('frame');
    mesh.box(length * 0.5, frameH, width + 0.16, {
      at: [-hx + length * 0.25, frameH / 2, 0],
    });
    for (const z of [hz + 0.06, -(hz + 0.06)]) {
      mesh.box(length, frameH * 0.8, 0.08, {at: [0, frameH * 0.4, z]});
    }

    // 데크 — 힌지(−X, y = frameH)를 중심으로 들린다. box 의 Rz 가 +X 를 들어
    // 올리므로 각도를 그대로 준다.
    const hingeY = frameH;
    mesh.material('metal');
    mesh.box(deckLen, deckT, width, {
      at: [0, hingeY + rise / 2 - deckT / 2, 0],
      rotation: {z: angle},
    });
    // 미끄럼 방지 격자 — 데크 위에 얇게. 이것이 없으면 평범한 철판이다.
    mesh.material('warning');
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      mesh.box(0.05, 0.012, width * 0.9, {
        at: [-hx + length * t, hingeY + rise * t + deckT * 0.1, 0],
        rotation: {z: angle},
      });
    }

    // 힌지 — 창고 쪽 끝. 데크가 어디를 축으로 도는지 보여 주는 파트다.
    mesh.material('metal');
    for (const dz of [-hz * 0.7, 0, hz * 0.7]) {
      mesh.cylinder(0.05, 0.05, width * 0.24, {
        at: [-hx + 0.03, hingeY - deckT / 2, dz],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    }

    // 립 — 데크 앞끝에서 트럭 바닥으로 넘어가는 혀. 램프를 들면 함께 펴진다.
    const lipLen = 0.4;
    const lipAngle = angle * 0.35;
    mesh.material('metal');
    mesh.box(lipLen, deckT * 0.8, width * 0.94, {
      at: [
        hx + (Math.cos(lipAngle) * lipLen) / 2,
        hingeY + rise + (Math.sin(lipAngle) * lipLen) / 2 - deckT / 2,
        0,
      ],
      rotation: {z: lipAngle},
    });

    // 측면 토가드 — 데크와 프레임 사이 틈을 막는다. 발이 끼는 자리라 실물에도
    // 반드시 있고, 램프를 들수록 드러나는 틈만큼 높아진다.
    mesh.material('accent');
    for (const z of [hz - 0.02, -(hz - 0.02)]) {
      mesh.box(length * 0.96, rise + 0.06, 0.04, {
        at: [0, hingeY + (rise + 0.06) / 2 - 0.06, z],
      });
    }

    return mesh.finish();
  },
};

export default dockLeveler;
