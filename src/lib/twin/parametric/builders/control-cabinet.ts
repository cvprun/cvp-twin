import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/** 문 한 짝의 폭(m). 배전함은 이 치수의 배수로 나오므로 폭이 아니라 문 수가 파라미터다. */
const DOOR_WIDTH = 0.8;

/**
 * 전장 제어반(제어 캐비닛).
 *
 * 도면의 "전장 박스(에어컨 장착)"다. 폭을 직접 받지 않고 **문 개수**로 받는 것이
 * `machine-cabinet`(밀폐형 공작기계)·`switchgear-row`(배전반 열)와의 변별점이다 —
 * 실물 제어반이 800 mm 짝의 배수로 조립되므로, 문 개수가 곧 이 설비의 규모다.
 *
 * 에어컨은 옆면(-Z)에 붙는다. 문 쪽에 붙이면 문이 열리는 면을 막고, 뒷면(-X)은
 * 벽에 붙여 세우는 자리라 실물도 옆이나 문에만 단다.
 */
const controlCabinet: ParametricBuilder = {
  id: 'control-cabinet',
  nameKey: 'controlCabinet',
  category: 'machine',
  tags: ['electrical', 'cabinet', 'control', 'panel', 'enclosure'],
  params: {
    doors: {kind: 'integer', labelKey: 'doors', default: 2, min: 1, max: 4},
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 1.2,
      max: 2.6,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 0.6,
      min: 0.3,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    aircon: {kind: 'boolean', labelKey: 'aircon', default: true},
    beacon: {kind: 'boolean', labelKey: 'beacon', default: true},
  },
  build(params: ParamValues) {
    const doors = Math.min(4, int(params.doors, 2));
    const height = num(params.height, 2);
    const depth = num(params.depth, 0.6);
    const aircon = bool(params.aircon, true);
    const beacon = bool(params.beacon, true);

    const mesh = new MeshBuilder();
    const width = doors * DOOR_WIDTH;
    const hx = depth / 2;
    const hz = width / 2;
    const plinth = 0.1;
    const bodyH = Math.max(0.4, height - plinth);
    const bodyY = plinth + bodyH / 2;

    // 채널 베이스 — 몸체보다 들여 세운 그늘이 함체를 바닥에서 띄워 보이게 한다.
    mesh.material('frame');
    mesh.box(depth - 0.08, plinth, width - 0.08, {at: [0, plinth / 2, 0]});
    mesh.material('metal');
    mesh.box(depth, bodyH, width, {at: [0, bodyY, 0]});
    // 지붕은 조금 내밀어 물끊기를 만든다.
    mesh.box(depth + 0.06, 0.04, width + 0.06, {at: [0, height + 0.02, 0]});

    // 문 — 짝마다 손잡이·잠금·경첩. 세로 이음선이 문 수를 세게 한다.
    const doorH = bodyH * 0.9;
    const doorY = plinth + bodyH * 0.5;
    for (let i = 0; i < doors; i++) {
      const cz = -hz + DOOR_WIDTH * (i + 0.5);
      mesh.material('metal');
      mesh.box(0.03, doorH, DOOR_WIDTH - 0.03, {at: [hx + 0.015, doorY, cz]});
      mesh.material('frame');
      for (const dz of [-(DOOR_WIDTH - 0.03) / 2, (DOOR_WIDTH - 0.03) / 2]) {
        mesh.box(0.035, doorH, 0.02, {at: [hx + 0.02, doorY, cz + dz]});
      }
      // 손잡이와 실린더 자물쇠.
      mesh.material('accent');
      mesh.box(0.035, 0.26, 0.035, {at: [hx + 0.05, doorY, cz + DOOR_WIDTH * 0.36]});
      mesh.material('metal');
      mesh.cylinder(0.022, 0.022, 0.03, {
        at: [hx + 0.045, doorY - 0.2, cz + DOOR_WIDTH * 0.36],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
      for (const dy of [doorH * 0.36, -doorH * 0.36]) {
        mesh.cylinder(0.016, 0.016, 0.05, {
          at: [hx + 0.026, doorY + dy, cz - DOOR_WIDTH * 0.46],
          segments: 8,
        });
      }
      // 명판 — 반이 무엇을 제어하는지 붙이는 자리.
      mesh.material('accent');
      mesh.box(0.008, 0.1, DOOR_WIDTH * 0.42, {
        at: [hx + 0.034, doorY + doorH * 0.4, cz],
      });
    }

    // 하부 케이블 인입 글랜드 판.
    mesh.material('warning');
    mesh.box(depth * 0.8, 0.04, width * 0.9, {at: [0, plinth + 0.02, 0]});

    if (aircon) {
      // 패널 쿨러 — 함체 옆에 붙는 별개 유닛. 루버와 드레인이 붙어야 에어컨으로
      // 읽힌다(민무늬 상자면 단순히 덧붙인 함체다).
      const acH = Math.min(0.9, bodyH * 0.5);
      const acY = plinth + bodyH * 0.55;
      mesh.material('metal');
      mesh.box(depth * 0.62, acH, 0.22, {at: [0, acY, -hz - 0.11]});
      mesh.material('frame');
      for (let i = 0; i < 4; i++) {
        mesh.box(depth * 0.5, 0.03, 0.03, {
          at: [0, acY + acH * 0.28 - i * 0.07, -hz - 0.225],
        });
      }
      mesh.material('rubber');
      mesh.cylinder(0.014, 0.014, acY - acH / 2, {
        at: [depth * 0.24, (acY - acH / 2) / 2, -hz - 0.12],
        segments: 8,
        caps: false,
      });
    }

    if (beacon) {
      // 타워램프 — 크기는 함체를 따르지 않는다. 실물이 규격품이다.
      const bz = hz - 0.22;
      mesh.material('metal').cylinder(0.02, 0.02, 0.1, {
        at: [0, height + 0.09, bz],
        segments: 10,
      });
      const lamps = ['warning', 'accent', 'glass'] as const;
      lamps.forEach((lamp, i) => {
        mesh.material(lamp).cylinder(0.05, 0.05, 0.07, {
          at: [0, height + 0.18 + i * 0.07, bz],
          segments: 12,
          caps: false,
        });
      });
      mesh.material('frame').cylinder(0.045, 0.052, 0.03, {
        at: [0, height + 0.395, bz],
        segments: 12,
      });
    }

    return mesh.finish();
  },
};

export default controlCabinet;
