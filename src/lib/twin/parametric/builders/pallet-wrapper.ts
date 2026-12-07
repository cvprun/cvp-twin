import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  button,
  emergencyStop,
  face,
  plate,
  stackLight,
} from '@/lib/twin/parametric/builders/machine-parts';
import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 팔레트 랩핑기(스트레치 래퍼).
 *
 * 턴테이블 위의 팔레트가 돌고 마스트의 필름 캐리지가 오르내리며 감는다.
 * 회전을 `spin` 이 아니라 `rotation`(joint, 목표 각)으로 선언한 것은
 * turntable 과 같은 이유다 — 뷰어가 `spin` 을 소비하지 않고, 실물 제어도
 * "몇 바퀴/어느 각도"로 말한다.
 */
const palletWrapper: ParametricBuilder = {
  id: 'pallet-wrapper',
  nameKey: 'palletWrapper',
  category: 'machine',
  tags: ['wrapper', 'stretch', 'packaging', 'pallet', 'turntable'],
  anim: [
    {name: 'rotation', kind: 'joint'},
    {name: 'carriage', kind: 'lift'},
  ],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.6,
      min: 1,
      max: 2.6,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.6,
      min: 1.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    rotation: {
      kind: 'number',
      labelKey: 'rotation',
      default: 0,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
    carriage: {
      kind: 'number',
      labelKey: 'carriage',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.6);
    const mastH = num(params.height, 2.6);
    const angle = num(params.rotation, 0) * RAD;
    const carriage = Math.min(1, Math.max(0, num(params.carriage, 0.3)));

    const r = diameter / 2;
    const deckT = 0.1;
    // 마스트는 턴테이블 옆에 선다 — 겹치면 팔레트가 들어갈 자리가 없다.
    const mastX = -(r + 0.35);
    const mastW = 0.26;
    // 맨 아래에서도 필름 롤이 바닥에 닿지 않게 행정의 시작을 롤 반 높이 위로 둔다. 끝은 그대로다.
    const carriageY = 0.32 + carriage * (mastH - 0.97);
    const baseT = 0.12;

    const mesh = new MeshBuilder();

    // 턴테이블 — 낮은 원반. 지게차가 팔레트를 얹어야 하므로 문턱이 낮다. 고정된 짙은 받침 링 위에서 밝은
    // 상판이 돈다. 상판의 바큇살 판과 표식이 돌아야 각도가 눈에 읽힌다(원판 자체는 돌아도 그대로 보인다).
    mesh.lathe(
      [
        [r, 0],
        [r, deckT * 0.45],
        [r * 0.97, deckT * 0.5],
      ],
      {segments: 32, crease: 30, material: 'steel'}
    );
    mesh.lathe(
      [
        [r * 0.985, deckT * 0.5],
        [r * 0.985, deckT - 0.012],
        [r * 0.97, deckT],
        [0, deckT],
      ],
      {segments: 32, crease: 30, material: 'housing'}
    );
    const [ca, sa] = [Math.cos(angle), Math.sin(angle)];
    const onDeck = (d: number, y: number): [number, number, number] => [
      ca * d,
      y,
      -sa * d,
    ];
    for (let i = 0; i < 4; i++) {
      const a = angle + (i * Math.PI) / 2;
      const [c, s] = [Math.cos(a), Math.sin(a)];
      mesh.box(r * 0.62, 0.006, 0.06, {
        at: [c * r * 0.6, deckT + 0.003, -s * r * 0.6],
        rotation: {y: a},
        material: 'steel',
      });
    }
    mesh.cylinder(r * 0.22, r * 0.24, 0.02, {
      at: [0, deckT + 0.01, 0],
      segments: 20,
      material: 'steel',
    });
    // 회전 표시 — 데크 가장자리의 표식. 각도를 눈으로 읽는 유일한 단서다.
    mesh.box(0.22, 0.012, 0.1, {
      at: onDeck(r * 0.82, deckT + 0.006),
      rotation: {y: angle},
      material: 'warning',
    });

    // 진입 램프 — 핸드 파레트 트럭이 올라오는 자리(+X 쪽). 쐐기 단면이라 바닥 아래로 내려가지 않는다.
    mesh.extrude(
      [
        [r - 0.02, 0],
        [r + 0.36, 0],
        [r + 0.36, 0.01],
        [r - 0.02, deckT * 0.5],
      ],
      diameter * 0.6,
      {material: 'steel'}
    );
    for (let i = 0; i < 4; i++) {
      const t = (i + 0.5) / 4;
      mesh.box(0.02, 0.006, diameter * 0.56, {
        at: [r + 0.36 - t * 0.36, 0.01 + t * (deckT * 0.5 - 0.01) + 0.002, 0],
        rotation: {z: Math.atan2(deckT * 0.5 - 0.01, 0.38)},
        material: 'rubber',
      });
    }

    // 마스트 받침과 턴테이블을 잇는 팔 — 한 몸으로 앵커링되는 기계라 바닥에서 이어져야 한다.
    mesh.bevelBox(mastW * 2.2, baseT, mastW * 3, {
      at: [mastX, baseT / 2, 0],
      bevel: 0.015,
      material: 'steel',
    });
    mesh.box(0.4, deckT * 0.4, 0.3, {
      at: [mastX + mastW * 1.1 + 0.15, deckT * 0.2, 0],
      material: 'steel',
    });

    // 마스트 — 모서리 깎은 기둥과 앞면 가이드 레일, 체인 덮개 홈, 위 덮개.
    mesh.bevelBox(mastW, mastH, mastW * 0.9, {
      at: [mastX, baseT + mastH / 2, 0],
      bevel: 0.02,
      material: 'accent',
    });
    mesh.box(mastW + 0.02, 0.05, mastW * 0.9 + 0.02, {
      at: [mastX, baseT + mastH - 0.02, 0],
      material: 'steel',
    });
    for (const dz of [mastW * 0.32, -mastW * 0.32]) {
      mesh.box(0.03, mastH * 0.94, 0.04, {
        at: [mastX + mastW / 2 + 0.015, baseT + mastH / 2, dz],
        material: 'chrome',
      });
    }
    mesh.box(0.006, mastH * 0.9, mastW * 0.3, {
      at: [mastX + mastW / 2 + 0.003, baseT + mastH / 2, 0],
      material: 'rubber',
    });

    // 필름 캐리지 — 레일에 물린 뒤판, 위아래 틀판, 그 사이의 필름 롤 · 프리스트레치 롤러 둘 · 구동 함.
    // 롤이 바깥에 드러나야 랩핑기로 읽힌다. 앞 끝은 턴테이블 가장자리 안쪽까지만 나온다 — 그 안은 팔레트 자리다.
    const carBack = mastX + mastW / 2 + 0.02;
    const carFront = mastX + mastW * 0.7 + 0.27;
    const carD = carFront - carBack;
    mesh.box(0.06, 0.4, 0.4, {at: [carBack + 0.03, carriageY, 0], material: 'steel'});
    for (const dy of [0.27, -0.27]) {
      mesh.bevelBox(carD, 0.03, 0.46, {
        at: [carBack + carD / 2, carriageY + dy, 0],
        bevel: 0.008,
        material: 'housing',
      });
    }
    mesh.bevelBox(carD * 0.6, 0.51, 0.1, {
      at: [carBack + carD * 0.3 + 0.03, carriageY, 0.17],
      bevel: 0.015,
      material: 'housing',
    });
    for (const [dx, dz] of [
      [carD * 0.82, 0.02],
      [carD * 0.62, 0.1],
    ] as const) {
      mesh.cylinder(0.04, 0.04, 0.51, {
        at: [carBack + dx, carriageY, dz],
        segments: 12,
        caps: false,
        material: 'chrome',
      });
    }
    // 필름 롤 — 반투명 필름 안에 종이 심이 비친다.
    const rollX = carBack + carD * 0.55;
    mesh.cylinder(0.11, 0.11, 0.5, {
      at: [rollX, carriageY, -0.1],
      segments: 18,
      material: 'glass',
    });
    mesh.cylinder(0.038, 0.038, 0.51, {
      at: [rollX, carriageY, -0.1],
      segments: 10,
      material: 'wood',
    });

    // 조작반 — 마스트 뒤(−X)에 붙은 함. 경광등이 그 위에 선다(마스트 꼭대기는 캐리지가 쓰는 자리다).
    const panelY = baseT + mastH * 0.62;
    const panelH = 0.42;
    mesh.bevelBox(0.12, panelH, 0.32, {
      at: [mastX - mastW / 2 - 0.06, panelY, 0],
      bevel: 0.015,
      material: 'housing',
    });
    const panel = face([mastX - mastW / 2 - 0.12, panelY, 0], -Math.PI / 2);
    plate(mesh, panel, 0, panelH * 0.18, 0.24, 0.14, 0.004, 'screen');
    emergencyStop(mesh, panel, -0.07, -panelH * 0.22);
    button(mesh, panel, 0.04, -panelH * 0.22, 0.014, 'led');
    button(mesh, panel, 0.1, -panelH * 0.22, 0.014, 'rubber');
    stackLight(mesh, mastX - mastW / 2 - 0.06, panelY + panelH / 2, 0.08);

    // 바닥 안전 구역 — 도는 물건 주변이라 현장에서도 칠해져 있다.
    mesh.material('warning');
    mesh.arcBand(r + 0.12, r + 0.24, 0.008, 360, {
      at: [0, 0.004, 0],
      segments: 28,
    });

    return mesh.finish();
  },
};

export default palletWrapper;
