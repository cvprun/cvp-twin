import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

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
 *
 * 전원은 모서리를 깎은 회색 판금 함체다. 앞면에 표시창 · 노브 · 출력 소켓 · 흡기 루버가, 옆면에
 * 통풍 루버와 토치 케이블 걸이가 붙는다. 피더는 선회판 위의 별개 함체로,
 * 옆(+Z)의 투명 문 너머로 와이어 스풀이 보이고 앞에서 토치 케이블이 나간다. 카트는 뒤 고정 차륜 ·
 * 앞 캐스터 · 뒤 손잡이를 갖고, 뒤 받침에 체인으로 묶인 가스병과 조정기가 선다.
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
    const bodyTop = deckY + bodyH;
    // 병을 뒤에 세우면 데크가 그만큼 자라야 한다 — 데크 밖에 세운 병은 허공에
    // 떠서, 무엇이 받치고 있는지 실루엣에서 사라진다.
    const bottleX = -hx - BOTTLE_RADIUS - 0.06;
    const deckLen = depth + 0.1 + (bottle ? 0.36 : 0);
    const deckCx = bottle ? -0.18 : 0;
    const deckBack = deckCx - deckLen / 2;

    if (cart) {
      // 데크 — 강판 위에 앞뒤 가로대. 뒤는 고정 차륜, 앞은 캐스터. 앞뒤가 다른 것이 카트로
      // 읽히게 하는 단서다.
      mesh.material('steel');
      mesh.box(deckLen, 0.035, width + 0.06, {at: [deckCx, deckY - 0.0175, 0]});
      for (const sz of [1, -1]) {
        mesh.box(deckLen, 0.05, 0.03, {at: [deckCx, deckY - 0.04, sz * (hz + 0.015)]});
      }
      const rearX = -hx + 0.14;
      const casterX = hx - 0.13;
      const casterR = wheelR * 0.62;
      mesh.box(0.05, 0.05, width - 0.02, {at: [rearX, wheelR, 0]});
      for (const z of [hz - 0.04, -(hz - 0.04)]) {
        mesh.material('rubber');
        mesh.cylinder(wheelR, wheelR, 0.05, {
          at: [rearX, wheelR, z],
          rotation: {x: Math.PI / 2},
          segments: 16,
        });
        mesh.material('chrome');
        mesh.cylinder(wheelR * 0.5, wheelR * 0.5, 0.056, {
          at: [rearX, wheelR, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
        // 캐스터 — 선회 받침과 포크.
        mesh.material('steel');
        mesh.cylinder(0.03, 0.03, 0.02, {at: [casterX, deckY - 0.045, z], segments: 8});
        mesh.box(0.05, deckY - 0.055 - casterR, 0.05, {
          at: [casterX - 0.02, (deckY - 0.055 + casterR) / 2, z],
        });
        mesh.material('rubber');
        mesh.cylinder(casterR, casterR, 0.035, {
          at: [casterX - 0.03, casterR, z],
          rotation: {x: Math.PI / 2},
          segments: 12,
        });
      }

      // 뒤 손잡이 — 두 기둥과 고무 그립. 병을 묶는 기둥도 겸한다.
      mesh.material('chrome');
      const handleX = -hx - 0.06;
      for (const z of [hz - 0.05, -(hz - 0.05)]) {
        mesh.cylinderBetween([handleX, deckY, z], [handleX, bodyTop, z], 0.016, {
          segments: 8,
        });
      }
      mesh.material('rubber');
      mesh.cylinder(0.024, 0.024, width - 0.06, {
        at: [handleX, bodyTop, 0],
        rotation: {x: Math.PI / 2},
        segments: 10,
      });
    } else {
      mesh.material('steel').box(deckLen, deckY, width + 0.06, {
        at: [deckCx, deckY / 2, 0],
      });
    }

    // 전원 함체 — 모서리를 깎은 판금 상자. 옆면에 브랜드 띠와 통풍 루버.
    mesh.material('housing');
    mesh.bevelBox(depth, bodyH, width, {at: [0, bodyY, 0], bevel: 0.022});
    mesh.material('accent');
    for (const sz of [1, -1]) {
      mesh.box(depth * 0.86, 0.04, 0.004, {
        at: [0, bodyTop - bodyH * 0.1, sz * (hz + 0.002)],
      });
    }
    mesh.material('steel');
    const louvres = Math.max(3, Math.min(7, Math.floor(bodyH / 0.1)));
    for (const sz of [1, -1]) {
      for (let i = 0; i < louvres; i++) {
        mesh.box(depth * 0.4, 0.012, 0.005, {
          at: [-depth * 0.18, deckY + bodyH * 0.18 + i * 0.035, sz * (hz + 0.0025)],
        });
      }
    }
    // 뒷면 팬 그릴.
    const fanR = Math.min(bodyH, width) * 0.28;
    mesh.material('rubber');
    mesh.cylinder(fanR, fanR, 0.008, {
      at: [-hx - 0.004, bodyY + bodyH * 0.12, 0],
      rotation: {z: Math.PI / 2},
      segments: 16,
    });
    mesh.material('steel');
    for (let i = 0; i < 3; i++) {
      mesh.box(0.006, 0.01, fanR * 1.9, {
        at: [-hx - 0.009, bodyY + bodyH * 0.12 + (i - 1) * fanR * 0.5, 0],
      });
    }

    // 조작 패널(+X) — 검은 패널에 표시창 · 노브 · 표시등, 아래에 출력 소켓(±)과 흡기 루버.
    // 이 면이 있어야 상자가 용접기로 읽힌다.
    const face = hx;
    const panelY = deckY + bodyH * 0.66;
    const panelH = bodyH * 0.42;
    mesh.material('rubber');
    mesh.box(0.008, panelH, width * 0.82, {at: [face + 0.004, panelY, 0]});
    mesh.material('screen');
    mesh.box(0.004, panelH * 0.3, width * 0.36, {
      at: [face + 0.01, panelY + panelH * 0.2, -width * 0.16],
    });
    mesh.material('led');
    mesh.box(0.006, 0.02, 0.02, {
      at: [face + 0.011, panelY + panelH * 0.2, width * 0.12],
    });
    mesh.material('housing');
    for (const [dz, dy] of [
      [0.16, -0.18],
      [-0.06, -0.18],
      [0.3, 0.2],
    ] as const) {
      mesh.cylinder(0.034, 0.03, 0.04, {
        at: [face + 0.028, panelY + panelH * dy, width * dz],
        rotation: {z: -Math.PI / 2},
        segments: 12,
      });
    }
    // 출력 소켓 — 케이블이 물리는 자리. 검은 테 안의 금속 단자.
    const socketY = deckY + bodyH * 0.3;
    for (const dz of [-0.24, 0.24]) {
      mesh.material('rubber');
      mesh.cylinder(0.036, 0.036, 0.03, {
        at: [face + 0.015, socketY, width * dz],
        rotation: {z: Math.PI / 2},
        segments: 12,
      });
      mesh.material('chrome');
      mesh.cylinder(0.014, 0.014, 0.034, {
        at: [face + 0.018, socketY, width * dz],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
    }
    mesh.material('signal');
    mesh.box(0.02, 0.05, 0.05, {at: [face + 0.01, socketY, 0]});
    mesh.material('steel');
    for (let i = 0; i < 3; i++) {
      mesh.box(0.005, 0.012, width * 0.6, {
        at: [face + 0.0025, deckY + bodyH * 0.12 + i * 0.03, 0],
      });
    }

    // 케이블 걸이와 감긴 케이블(-Z 옆면). 링 하나로 "선이 딸린 기계"가 된다.
    const coilY = deckY + bodyH * 0.5;
    const coilZ = -hz - 0.04;
    mesh.material('steel');
    mesh.box(0.04, 0.03, 0.05, {at: [0, coilY + 0.13, -hz - 0.025]});
    mesh.material('rubber');
    mesh.torus(0.13, 0.024, {
      at: [0, coilY, coilZ],
      rotation: {x: Math.PI / 2},
      segments: 16,
      tubeSegments: 6,
    });

    if (feeder) {
      // 와이어 피더 — 선회판 위의 별개 함체. 옆(+Z) 투명 문 안쪽에 스풀이 걸린다.
      const caseX = depth * 0.6;
      const caseZ = width * 0.72;
      const caseH = 0.29;
      const fx = hx - depth * 0.32;
      const fy = bodyTop + 0.03 + caseH / 2;
      const bay = Math.min(0.08, caseZ * 0.3);
      mesh.material('steel');
      mesh.cylinder(
        Math.min(caseX, caseZ) * 0.35,
        Math.min(caseX, caseZ) * 0.35,
        0.03,
        {
          at: [fx, bodyTop + 0.015, 0],
          segments: 14,
        }
      );
      mesh.material('housing');
      mesh.bevelBox(caseX, caseH, caseZ - bay, {
        at: [fx, fy, -bay / 2],
        bevel: 0.015,
      });
      // 스풀 칸의 위아래 테두리.
      for (const sy of [1, -1]) {
        mesh.box(caseX, 0.02, bay, {
          at: [fx, fy + sy * (caseH / 2 - 0.01), caseZ / 2 - bay / 2],
        });
      }
      mesh.material('accent');
      mesh.box(caseX * 0.9, 0.03, 0.004, {
        at: [fx, fy + caseH * 0.3, -caseZ / 2 - 0.002],
      });

      // 스풀 — 축(Z)에 꽂힌 검은 플랜지 둘과 감긴 와이어.
      const spoolR = Math.min(0.15, caseX * 0.42, caseH * 0.44);
      const spoolW = bay * 0.7;
      const spoolZ = caseZ / 2 - bay / 2;
      mesh.material('metal');
      mesh.cylinder(spoolR * 0.86, spoolR * 0.86, spoolW, {
        at: [fx, fy, spoolZ],
        rotation: {x: Math.PI / 2},
        segments: 16,
      });
      mesh.material('rubber');
      for (const s of [1, -1]) {
        mesh.cylinder(spoolR, spoolR, 0.008, {
          at: [fx, fy, spoolZ + (s * spoolW) / 2],
          rotation: {x: Math.PI / 2},
          segments: 16,
        });
      }
      mesh.material('glass');
      mesh.box(caseX - 0.01, caseH - 0.01, 0.006, {at: [fx, fy, caseZ / 2 + 0.003]});

      // 피더 손잡이.
      mesh.material('chrome');
      for (const sx of [1, -1]) {
        mesh.box(0.02, 0.03, 0.02, {
          at: [fx + sx * caseX * 0.3, fy + caseH / 2 + 0.015, -bay / 2],
        });
      }
      mesh.material('rubber');
      mesh.cylinder(0.016, 0.016, caseX * 0.64, {
        at: [fx, fy + caseH / 2 + 0.03, -bay / 2],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });

      // 토치 케이블 — 앞의 유로 커넥터에서 나와 옆면 걸이의 코일로 내려간다.
      const euroX = fx + caseX / 2;
      const euroY = fy - caseH * 0.15;
      mesh.material('chrome');
      mesh.cylinder(0.03, 0.03, 0.04, {
        at: [euroX + 0.02, euroY, 0],
        rotation: {z: Math.PI / 2},
        segments: 10,
      });
      const corner: Vec3 = [
        Math.min(hx + 0.03, euroX + 0.06),
        euroY - 0.04,
        -caseZ * 0.4,
      ];
      const drop: Vec3 = [0.06, coilY + 0.13, coilZ];
      mesh.material('rubber');
      mesh.cylinderBetween([euroX + 0.04, euroY, 0], corner, 0.018, {segments: 8});
      mesh.sphere(0.018, {at: corner, segments: 8, rings: 4});
      mesh.cylinderBetween(corner, drop, 0.018, {segments: 8});
    }

    if (bottle) {
      // 가스 실린더는 규격품이라 함체 치수를 따르지 않는다. 카트 뒤에 세우고
      // 체인으로 묶는다 — 묶이지 않은 병은 현장 규정 위반이라 눈에 걸린다.
      const bx = bottleX;
      const by = deckY;
      const R = BOTTLE_RADIUS;
      mesh.material('steel');
      mesh.box(0.03, 0.06, width * 0.7, {at: [deckBack + 0.03, deckY + 0.03, 0]});
      mesh.material('accent');
      mesh.lathe(
        [
          [0, by],
          [R * 0.92, by],
          [R, by + 0.03],
          [R, by + BOTTLE_HEIGHT * 0.84],
          [R * 0.86, by + BOTTLE_HEIGHT * 0.93],
          [R * 0.5, by + BOTTLE_HEIGHT * 0.985],
          [R * 0.3, by + BOTTLE_HEIGHT],
          [0, by + BOTTLE_HEIGHT],
        ],
        {at: [bx, 0, 0], segments: 16, crease: 30}
      );
      // 체인 — 손잡이 기둥에 걸린 고리.
      mesh.material('steel');
      mesh.torus(R + 0.008, 0.007, {
        at: [bx, by + BOTTLE_HEIGHT * 0.66, 0],
        segments: 16,
        tubeSegments: 4,
      });
      // 밸브 · 조정기 · 압력계 둘 · 보호 링.
      const top = by + BOTTLE_HEIGHT;
      mesh.material('chrome');
      mesh.cylinder(0.024, 0.03, 0.08, {at: [bx, top + 0.04, 0], segments: 10});
      mesh.box(0.08, 0.05, 0.045, {at: [bx + 0.05, top + 0.07, 0]});
      for (const dz of [0.04, -0.04]) {
        mesh.cylinder(0.032, 0.032, 0.02, {
          at: [bx + 0.08, top + 0.1, dz],
          rotation: {z: Math.PI / 2},
          segments: 12,
        });
        mesh.material('paint');
        mesh.cylinder(0.026, 0.026, 0.004, {
          at: [bx + 0.0905, top + 0.1, dz],
          rotation: {z: Math.PI / 2},
          segments: 12,
        });
        mesh.material('chrome');
      }
      mesh.material('steel');
      mesh.lathe(
        [
          [0.06, top - 0.02],
          [0.064, top + 0.14],
          [0.054, top + 0.14],
          [0.05, top - 0.02],
        ],
        {at: [bx, 0, 0], segments: 14, crease: 30}
      );
      // 가스 호스 — 조정기에서 피더(없으면 함체 뒤)로.
      mesh.material('rubber');
      const hoseEnd: Vec3 = feeder
        ? [hx - depth * 0.62, bodyTop + 0.1, -width * 0.2]
        : [-hx, bodyTop - 0.08, -width * 0.2];
      // 호스는 손잡이 뒤로 처졌다가 올라간다 — 곧은 선은 줄을 당겨 놓은 것처럼 보인다.
      const sag: Vec3 = [-hx - 0.03, bodyTop - 0.02, -width * 0.2];
      mesh.cylinderBetween([bx + 0.09, top + 0.06, 0], sag, 0.008, {segments: 6});
      mesh.cylinderBetween(sag, hoseEnd, 0.008, {segments: 6});
    }

    return mesh.finish();
  },
};

export default weldPowerSource;
