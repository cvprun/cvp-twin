import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  button,
  face,
  louvre,
  plate,
  stackLight,
} from '@/lib/twin/parametric/builders/machine-parts';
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

    // 받침대 — 몸체보다 들여 세운 짙은 판과 검은 모서리 블록. 그늘이 함체를 바닥에서 띄워 보이게 하고, 모서리
    // 블록이 있어야 받침대가 함체와 따로 조립되는 부품으로 읽힌다.
    mesh.box(depth - 0.04, plinth, width - 0.04, {
      at: [0, plinth / 2, 0],
      material: 'steel',
    });
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.1, plinth, 0.1, {
          at: [sx * (hx - 0.07), plinth / 2, sz * (hz - 0.07)],
          material: 'rubber',
        });
      }
    }
    // 몸체와 지붕. 지붕은 조금 내밀어 물끊기를 만든다.
    mesh.bevelBox(depth, bodyH, width, {
      at: [0, bodyY, 0],
      bevel: 0.012,
      material: 'housing',
    });
    mesh.bevelBox(depth + 0.06, 0.04, width + 0.06, {
      at: [0, height + 0.02, 0],
      bevel: 0.01,
      material: 'housing',
    });

    // 문 — 짝마다 판문 · 손잡이 · 경첩 · 명판. 문 사이의 검은 틈이 문 수를 세게 한다.
    const doorH = bodyH * 0.94;
    const doorY = plinth + bodyH * 0.5;
    const leafW = DOOR_WIDTH - 0.008;
    const front = face([hx, doorY, 0], Math.PI / 2);
    for (let i = 1; i < doors; i++) {
      plate(mesh, front, -hz + DOOR_WIDTH * i, 0, 0.012, doorH, 0.002, 'rubber');
    }
    for (let i = 0; i < doors; i++) {
      // 정면(+X)에서 보면 u 는 −Z 쪽이 오른쪽이다. 경첩을 오른쪽, 손잡이를 왼쪽에 둔다.
      const u = -(-hz + DOOR_WIDTH * (i + 0.5));
      mesh.bevelBox(0.02, doorH, leafW, {
        at: [hx + 0.01, doorY, -u],
        bevel: 0.006,
        material: 'housing',
      });
      const leaf = face([hx + 0.02, doorY, 0], Math.PI / 2);
      // 손잡이 — 검은 받침판 위에 누운 크롬 레버, 그 아래 실린더 자물쇠.
      const hu = u - leafW / 2 + 0.07;
      plate(mesh, leaf, hu, 0, 0.05, 0.2, 0.012, 'rubber');
      plate(mesh, leaf, hu, 0.02, 0.024, 0.13, 0.03, 'chrome', 0.012);
      button(mesh, leaf, hu, -0.07, 0.01, 'chrome', 0.012);
      // 경첩 — 문의 반대 가장자리에 셋.
      for (const v of [-0.4, 0, 0.4]) {
        mesh.box(0.016, 0.08, 0.02, {
          at: leaf.at(u + leafW / 2 + 0.002, v * doorH, -0.008),
          material: 'steel',
        });
      }
      // 명판 꽂이 — 반이 무엇을 제어하는지 적는 자리. 첫 문에는 감전 경고가 그 옆에 붙는다.
      plate(mesh, leaf, u, doorH * 0.4, leafW * 0.42, 0.08, 0.004, 'metal');
      if (i === 0) {
        plate(mesh, leaf, u + leafW * 0.32, doorH * 0.4, 0.08, 0.07, 0.004, 'warning');
      }
      // 필터 팬 — 짝수 번째 문의 아래 흡기 · 위 배기. 모든 문에 달면 소형 함에서 문 전체가 루버로 덮인다.
      if (i % 2 === 0) {
        const fan = Math.min(0.26, leafW * 0.36, doorH * 0.16);
        plate(mesh, leaf, u, -doorH * 0.36, fan + 0.03, fan + 0.03, 0.01, 'steel');
        louvre(
          mesh,
          face(leaf.at(u, -doorH * 0.36, 0.01), Math.PI / 2),
          0,
          0,
          fan,
          fan
        );
        plate(mesh, leaf, u, doorH * 0.24, fan + 0.03, fan * 0.7, 0.01, 'steel');
        louvre(
          mesh,
          face(leaf.at(u, doorH * 0.24, 0.01), Math.PI / 2),
          0,
          0,
          fan,
          fan * 0.6
        );
      }
    }

    // 옆면(+Z) 판 — 큰 면의 이음매.
    const side = face([0, plinth, hz], 0);
    plate(mesh, side, 0, bodyH * 0.5, depth * 0.8, bodyH * 0.9, 0.003, 'housing');

    if (aircon) {
      // 패널 쿨러 — 함체 옆에 붙는 별개 유닛. 위 흡기 · 아래 배기 그릴과 작은 표시창, 드레인 호스가 붙어야
      // 에어컨으로 읽힌다(민무늬 상자면 단순히 덧붙인 함체다).
      const acH = Math.min(0.9, bodyH * 0.5);
      const acY = plinth + bodyH * 0.55;
      const acD = depth * 0.62;
      mesh.bevelBox(acD, acH, 0.22, {
        at: [0, acY, -hz - 0.11],
        bevel: 0.015,
        material: 'housing',
      });
      const ac = face([0, acY, -hz - 0.22], Math.PI);
      louvre(mesh, ac, 0, acH * 0.26, acD * 0.78, acH * 0.3);
      louvre(mesh, ac, 0, -acH * 0.3, acD * 0.78, acH * 0.22);
      plate(
        mesh,
        ac,
        0,
        acH * 0.04,
        acD * 0.36,
        Math.min(0.06, acH * 0.1),
        0.004,
        'screen'
      );
      button(mesh, ac, acD * 0.28, acH * 0.04, 0.008, 'led');
      mesh.cylinder(0.012, 0.012, acY - acH / 2, {
        at: [depth * 0.24, (acY - acH / 2) / 2, -hz - 0.12],
        segments: 6,
        caps: false,
        material: 'rubber',
      });
    }

    if (beacon) {
      // 타워램프 — 크기는 함체를 따르지 않는다. 실물이 규격품이다.
      stackLight(mesh, 0, height + 0.04, hz - 0.22, 1.4, 0.077);
    }

    return mesh.finish();
  },
};

export default controlCabinet;
