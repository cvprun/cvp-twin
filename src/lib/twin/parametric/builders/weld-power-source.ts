import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/** 가스 실린더 규격(m). 40 L 병이 현장 표준이라 함체 크기를 따르지 않는다. */
const BOTTLE_HEIGHT = 1.3;
const BOTTLE_RADIUS = 0.11;

/**
 * 용접 전원(용접기) + 와이어 피더 카트.
 *
 * 도면의 Pro PFC 500R + ROBOT FEEDER 조합이다. 조작 면은 machine-cabinet 과 같은
 * 규약으로 +X 를 본다 — 라인의 작업 통로가 한쪽으로만 나므로, 정면이 고정돼 있어야
 * 회전만으로 여러 대의 앞을 같은 통로에 맞출 수 있다.
 */
const weldPowerSource: ParametricBuilder = {
  id: 'weld-power-source',
  nameKey: 'weldPowerSource',
  category: 'machine',
  tags: ['welding', 'power-source', 'feeder', 'cart', 'inverter'],
  params: {
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 0.9,
      min: 0.4,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.35,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.9,
      min: 0.5,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
    feeder: {kind: 'boolean', labelKey: 'feeder', default: true},
    cylinder: {kind: 'boolean', labelKey: 'gasCylinder', default: true},
    cart: {kind: 'boolean', labelKey: 'cart', default: true},
  },
  build(params: ParamValues) {
    const depth = num(params.depth, 0.9);
    const width = num(params.width, 0.6);
    const height = num(params.height, 0.9);
    const feeder = bool(params.feeder, true);
    const bottle = bool(params.cylinder, true);
    const cart = bool(params.cart, true);

    const mesh = new MeshBuilder();
    const hx = depth / 2;
    const hz = width / 2;
    const wheelR = 0.09;
    const deckY = cart ? wheelR * 2 : 0.04;
    const bodyH = Math.max(0.25, height - deckY);
    const bodyY = deckY + bodyH / 2;
    // 병을 뒤에 세우면 데크가 그만큼 자라야 한다 — 데크 밖에 세운 병은 허공에
    // 떠서, 무엇이 받치고 있는지 실루엣에서 사라진다.
    const bottleX = -hx - BOTTLE_RADIUS - 0.06;
    const deckLen = depth + 0.1 + (bottle ? 0.36 : 0);
    const deckCx = bottle ? -0.18 : 0;

    if (cart) {
      // 뒤는 고정 차륜, 앞은 캐스터. 앞뒤가 다른 것이 카트로 읽히게 하는 단서다.
      mesh.material('frame');
      mesh.box(deckLen, 0.05, width + 0.06, {at: [deckCx, deckY - 0.025, 0]});
      mesh.material('rubber');
      for (const z of [hz - 0.04, -(hz - 0.04)]) {
        mesh.cylinder(wheelR, wheelR, 0.05, {
          at: [-hx + 0.14, wheelR, z],
          rotation: {x: Math.PI / 2},
          segments: 14,
        });
        mesh.cylinder(wheelR * 0.62, wheelR * 0.62, 0.045, {
          at: [hx - 0.13, wheelR * 0.62, z],
          rotation: {x: Math.PI / 2},
          segments: 12,
        });
      }
      // 손잡이 — 뒤쪽으로 꺾여 나온다.
      mesh.material('metal');
      for (const z of [hz - 0.05, -(hz - 0.05)]) {
        mesh.box(0.04, bodyH * 0.5, 0.04, {
          at: [-hx - 0.06, deckY + bodyH * 0.75, z],
        });
      }
      mesh.box(0.05, 0.05, width - 0.06, {at: [-hx - 0.06, deckY + bodyH, 0]});
    } else {
      mesh.material('metal').box(deckLen, deckY, width + 0.06, {
        at: [deckCx, deckY / 2, 0],
      });
    }

    // 전원 함체.
    mesh.material('metal');
    mesh.box(depth, bodyH, width, {at: [0, bodyY, 0]});
    mesh.material('frame');
    mesh.box(depth + 0.03, 0.05, width + 0.03, {at: [0, deckY + bodyH - 0.025, 0]});

    // 조작 패널 — 노브·디스플레이·출력 단자. 이 면이 있어야 상자가 용접기로 읽힌다.
    const panelY = deckY + bodyH * 0.62;
    mesh.material('accent');
    mesh.box(0.025, bodyH * 0.46, width * 0.82, {at: [hx + 0.012, panelY, 0]});
    mesh.material('glass');
    mesh.box(0.015, bodyH * 0.14, width * 0.3, {
      at: [hx + 0.026, panelY + bodyH * 0.12, -width * 0.16],
    });
    mesh.material('metal');
    for (const dz of [0.18, 0.3]) {
      mesh.cylinder(0.035, 0.035, 0.04, {
        at: [hx + 0.04, panelY + bodyH * 0.11, width * dz],
        rotation: {z: Math.PI / 2},
        segments: 12,
      });
    }
    // 출력 단자(±) — 케이블이 물리는 자리.
    for (const dz of [-0.26, 0.26]) {
      mesh.cylinder(0.028, 0.028, 0.05, {
        at: [hx + 0.04, panelY - bodyH * 0.16, width * dz],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
    }

    // 후면 흡배기 루버.
    mesh.material('frame');
    const louvres = Math.max(2, Math.min(5, Math.floor(bodyH / 0.16)));
    for (let i = 0; i < louvres; i++) {
      mesh.box(0.02, 0.035, width * 0.62, {
        at: [-hx - 0.01, deckY + bodyH * 0.3 + i * 0.08, 0],
      });
    }

    // 케이블 코일 — 옆면에 걸린다. 링 하나로 "선이 딸린 기계"가 된다.
    mesh.material('rubber');
    mesh.arcBand(0.1, 0.16, 0.05, 360, {
      at: [0, deckY + bodyH * 0.5, -hz - 0.04],
      rotation: {x: Math.PI / 2},
      segments: 16,
    });

    if (feeder) {
      // 와이어 피더 — 함체 위에 얹힌 별개 유닛. 스풀이 밖으로 드러난다.
      const fh = 0.24;
      const fy = deckY + bodyH + fh / 2;
      mesh.material('frame');
      mesh.box(depth * 0.6, fh, width * 0.72, {at: [hx - depth * 0.32, fy, 0]});
      mesh.material('metal');
      mesh.cylinder(0.15, 0.15, 0.1, {
        at: [hx - depth * 0.32, fy + fh * 0.5 + 0.05, 0],
        segments: 16,
      });
      mesh.material('accent');
      mesh.cylinder(0.05, 0.05, 0.12, {
        at: [hx - depth * 0.32, fy + fh * 0.5 + 0.06, 0],
        segments: 12,
      });
      // 토치 케이블이 나가는 목.
      mesh.material('rubber');
      mesh.cylinder(0.022, 0.022, 0.26, {
        at: [hx - depth * 0.1, fy, 0],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
    }

    if (bottle) {
      // 가스 실린더는 규격품이라 함체 치수를 따르지 않는다. 카트 뒤에 세우고
      // 스트랩으로 묶는다 — 묶이지 않은 병은 현장 규정 위반이라 눈에 걸린다.
      const bx = bottleX;
      mesh.material('accent');
      mesh.cylinder(BOTTLE_RADIUS, BOTTLE_RADIUS, BOTTLE_HEIGHT, {
        at: [bx, deckY + BOTTLE_HEIGHT / 2, 0],
        segments: 16,
      });
      mesh.material('metal');
      mesh.cylinder(BOTTLE_RADIUS * 0.55, BOTTLE_RADIUS * 0.8, 0.14, {
        at: [bx, deckY + BOTTLE_HEIGHT + 0.07, 0],
        segments: 14,
      });
      mesh.cylinder(0.05, 0.05, 0.1, {
        at: [bx + 0.09, deckY + BOTTLE_HEIGHT + 0.06, 0],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
      mesh.material('warning');
      mesh.box(0.04, 0.05, BOTTLE_RADIUS * 2.4, {
        at: [bx + BOTTLE_RADIUS + 0.02, deckY + BOTTLE_HEIGHT * 0.62, 0],
      });
    }

    return mesh.finish();
  },
};

export default weldPowerSource;
