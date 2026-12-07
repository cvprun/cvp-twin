import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  button,
  emergencyStop,
  face,
  louvre,
  plate,
  pullHandle,
  stackLight,
} from '@/lib/twin/parametric/builders/machine-parts';
import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 밀폐형 공작기계(머시닝 센터 계열) 캐비닛.
 *
 * 폭이 Z, 깊이가 X 다. 도어·창·손잡이를 전부 +X 면에 몰아 둔 이유는 라인의 작업
 * 통로가 한쪽으로만 나기 때문이다 — 조작 면이 +X 로 고정돼 있어야 에디터에서
 * 회전만으로 여러 대의 정면을 같은 통로에 맞출 수 있다.
 */
const machineCabinet: ParametricBuilder = {
  id: 'machine-cabinet',
  nameKey: 'machineCabinet',
  category: 'machine',
  tags: ['machine', 'cnc', 'cabinet', 'enclosure'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 0.6,
      max: 6,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 1.6,
      min: 0.5,
      max: 4,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 0.8,
      max: 3.5,
      step: 0.05,
      unit: 'm',
    },
    window: {kind: 'boolean', labelKey: 'window', default: true},
    beacon: {kind: 'boolean', labelKey: 'beacon', default: true},
  },
  build(params: ParamValues) {
    const width = num(params.width, 2);
    const depth = num(params.depth, 1.6);
    const height = num(params.height, 2);
    const hasWindow = bool(params.window, true);
    const hasBeacon = bool(params.beacon, true);

    const mesh = new MeshBuilder();
    const halfX = depth / 2;
    const halfZ = width / 2;
    // 하부 받침(plinth)은 몸체보다 들여 세운다. 그 그늘이 없으면 캐비닛이 바닥에
    // 놓인 상자로 보이고 기계로 읽히지 않는다.
    const plinth = Math.min(0.18, height * 0.14);
    const bodyH = Math.max(0.3, height - plinth);
    const roofH = Math.min(0.06, bodyH * 0.05);
    const shellH = bodyH - roofH;
    const bevel = Math.min(0.04, depth * 0.03, width * 0.03);

    // 앵커 베이스 플레이트. y = 0 아래로는 아무것도 내려가지 않는다.
    mesh.box(depth + 0.08, 0.02, width + 0.08, {at: [0, 0.01, 0], material: 'steel'});
    mesh.bevelBox(depth - 0.12, plinth - 0.02, width - 0.12, {
      at: [0, 0.02 + (plinth - 0.02) / 2, 0],
      bevel: 0.01,
      material: 'steel',
    });

    // 판금 외장 — 모서리 깎은 몸통 위에 한 치 내민 지붕판. 지붕 밑의 회사 띠가 몸통을 두른다.
    mesh.bevelBox(depth, shellH, width, {
      at: [0, plinth + shellH / 2, 0],
      bevel,
      material: 'housing',
    });
    mesh.bevelBox(depth + 0.04, roofH, width + 0.04, {
      at: [0, height - roofH / 2, 0],
      bevel: Math.min(0.02, roofH * 0.4),
      material: 'housing',
    });
    const bandH = Math.min(0.05, shellH * 0.04);
    mesh.box(depth + 0.004, bandH, width + 0.004, {
      at: [0, height - roofH - bandH / 2 - 0.03, 0],
      material: 'accent',
    });

    // 정면 도어 — 판문 · 경첩 · 손잡이 · 명판. 문 안쪽 판이 몸통에서 3 cm 떠 이음매가 그늘로 읽힌다.
    const doorW = width * 0.62;
    const doorH = bodyH * 0.84;
    const doorY = plinth + doorH / 2 + bodyH * 0.06;
    const front = face([halfX, doorY, 0], Math.PI / 2);
    mesh.bevelBox(0.03, doorH, doorW, {
      at: [halfX + 0.015, doorY, 0],
      bevel: 0.008,
      material: 'housing',
    });
    const door = face([halfX + 0.03, doorY, 0], Math.PI / 2);
    // 경첩 — 문의 −Z 가장자리(정면에서 보아 오른쪽)에 세 마디.
    for (const v of [-0.38, 0, 0.38]) {
      mesh.cylinder(0.018, 0.018, Math.min(0.12, doorH * 0.1), {
        at: front.at(doorW / 2 + 0.012, v * doorH, 0.03),
        segments: 6,
        material: 'steel',
      });
    }
    const handleU = -(doorW / 2 - 0.12);
    pullHandle(mesh, door, handleU, 0, doorH * 0.42);
    button(mesh, door, handleU, -doorH * 0.28, 0.014, 'chrome');
    plate(
      mesh,
      door,
      0,
      -doorH * 0.4,
      Math.min(0.3, doorW * 0.4),
      0.06,
      0.004,
      'metal'
    );

    if (hasWindow) {
      // 관측창 — 안쪽의 어두운 작업실과 그 위의 조명 띠가 유리 너머로 비친다.
      const winW = width * 0.44;
      const winH = bodyH * 0.36;
      const winV = plinth + bodyH * 0.62 - doorY;
      plate(mesh, door, 0, winV, winW + 0.08, winH + 0.08, 0.012, 'steel');
      plate(mesh, door, 0, winV, winW, winH, 0.002, 'steel', 0.012);
      plate(
        mesh,
        door,
        0,
        winV + winH * 0.42,
        winW * 0.9,
        Math.min(0.03, winH * 0.08),
        0.002,
        'lamp',
        0.012
      );
      plate(mesh, door, 0, winV, winW, winH, 0.008, 'glass', 0.014);
    }

    // 후면 흡배기 루버. 날개 수는 몸체 높이로 정해 낮은 캐비닛에서 몸체를 뚫고 나가지 않게 한다.
    const rear = face([-halfX, 0, 0], -Math.PI / 2);
    louvre(
      mesh,
      rear,
      0,
      plinth + bodyH * 0.55,
      width * 0.5,
      Math.min(0.45, bodyH * 0.3)
    );
    // 옆면 점검판 — 큰 면에 이음매 하나와 열쇠 구멍을 둔다.
    for (const [yaw, z] of [
      [0, halfZ],
      [Math.PI, -halfZ],
    ] as const) {
      const side = face([0, plinth, z], yaw);
      plate(mesh, side, 0, shellH * 0.45, depth * 0.6, shellH * 0.7, 0.004, 'housing');
      button(mesh, side, depth * 0.24, shellH * 0.45, 0.012, 'chrome', 0.004);
    }

    // 받침 앞면 경고 띠(노랑/검정) — 발이 걸리는 높이라 현장에서 반드시 칠하는 자리다.
    const kick = face([halfX - 0.06, plinth / 2 + 0.01, 0], Math.PI / 2);
    const stripes = Math.max(4, Math.min(16, Math.round((width - 0.2) / 0.18)));
    const stripeW = (width - 0.2) / stripes;
    for (let i = 0; i < stripes; i++) {
      plate(
        mesh,
        kick,
        -(width - 0.2) / 2 + stripeW * (i + 0.5),
        0,
        stripeW,
        plinth * 0.5,
        0.004,
        i % 2 ? 'rubber' : 'warning'
      );
    }

    // 측면 펜던트(조작반). 스윙 암 끝에 매달린다. 치수를 몸체에 비례시키는 이유는,
    // 작은 캐비닛에 고정 크기 펜던트를 붙이면 기계보다 조작반이 커 보이기 때문이다.
    const pendX = halfX * 0.5;
    const pendY = plinth + bodyH * 0.7;
    const pendW = Math.min(0.3, depth * 0.5);
    const pendH = Math.min(0.4, bodyH * 0.45);
    mesh.box(0.08, 0.08, 0.02, {
      at: [pendX, pendY + pendH * 0.4, halfZ + 0.01],
      material: 'steel',
    });
    mesh.cylinder(0.025, 0.025, 0.27, {
      at: [pendX, pendY + pendH * 0.4, halfZ + 0.155],
      rotation: {x: Math.PI / 2},
      segments: 8,
      material: 'chrome',
    });
    mesh.bevelBox(pendW, pendH, 0.08, {
      at: [pendX, pendY, halfZ + 0.33],
      bevel: Math.min(0.015, pendW * 0.05),
      material: 'housing',
    });
    const pend = face([pendX, pendY, halfZ + 0.37], 0);
    plate(mesh, pend, 0, pendH * 0.18, pendW * 0.8, pendH * 0.44, 0.004, 'screen');
    emergencyStop(mesh, pend, -pendW * 0.25, -pendH * 0.28);
    button(mesh, pend, pendW * 0.08, -pendH * 0.28, 0.014, 'led');
    button(mesh, pend, pendW * 0.28, -pendH * 0.28, 0.014, 'rubber');

    if (hasBeacon) {
      // 타워램프. 크기는 파라미터를 따르지 않는다 — 실물이 기계 크기와 무관한 규격품이다.
      stackLight(mesh, -depth * 0.22, height, width * 0.28, 1.4, 0.12);
    }

    return mesh.finish();
  },
};

export default machineCabinet;
