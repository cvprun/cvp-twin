import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 저상형 AGV / AMR 대차.
 *
 * 진행 방향이 +X, 폭이 Z, 바닥이 y = 0 인 공통 규약을 따른다. AGV 는 경로를 따라
 * 움직이는 물건이라 뷰어가 진행도(position)를 걸었을 때 앞이 어느 쪽인지 지오메트리만
 * 보고 알 수 있어야 한다 — 라이다 · 센서 창 · 두꺼운 범퍼를 +X 끝에 몰아둔 이유다.
 *
 * 모습은 실제 AMR 을 따른다: 밝은 판금 외함이 바퀴를 거의 덮고, 앞뒤에 검정/노랑
 * 줄무늬 범퍼, 옆구리에 상태 LED 띠, 뒤 모서리에 비상정지 버튼이 있다. 바퀴는 외함
 * 아래로 아랫부분만 드러난다 — 바퀴가 다 보이면 장난감 자동차로 읽힌다.
 */
const agvCart: ParametricBuilder = {
  id: 'agv-cart',
  nameKey: 'agvCart',
  category: 'vehicle',
  tags: ['agv', 'amr', 'cart', 'transport'],
  anim: [{name: 'position', kind: 'travel'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 1.2,
      min: 0.4,
      max: 3,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.7,
      min: 0.3,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.32,
      min: 0.1,
      max: 1,
      step: 0.01,
      unit: 'm',
    },
    lidar: {kind: 'boolean', labelKey: 'lidar', default: true},
    // 바인딩이 없을 때 스스로 오간다. 값이 오면 물러난다.
    ...PATROL_PARAMS,
  },
  build(params: ParamValues) {
    const length = num(params.length, 1.2);
    const width = num(params.width, 0.7);
    const height = num(params.height, 0.32);
    const lidar = bool(params.lidar, true);

    const mesh = new MeshBuilder();
    const hx = length / 2;
    const wheelRadius = Math.min(height * 0.3, 0.12);
    const wheelWidth = Math.min(width * 0.12, 0.08);
    // 외함은 바퀴 지름보다 낮게 내려온다. 바퀴 윗부분이 외함에 묻혀야 실제 저상형
    // AGV 처럼 읽히고, 단순히 올려놓으면 장난감 자동차가 된다.
    const bodyBottom = wheelRadius * 1.15;
    const bodyHeight = height - bodyBottom;
    const bodyDepth = width - 0.01;
    const hz = bodyDepth / 2;
    const bevel = Math.min(0.06, bodyHeight * 0.2, length * 0.08);
    const bodyY = bodyBottom + bodyHeight / 2;

    // 외함 — 밝은 회색 판금. 모서리를 깎아 빛이 한 줄 맺힌다.
    mesh.material('housing');
    mesh.bevelBox(length, bodyHeight, bodyDepth, {at: [0, bodyY, 0], bevel});

    // 하부 섀시 — 두 바퀴 열 사이에서 외함 밑으로 드러나는 짙은 강철 판.
    const wheelZ = hz - wheelWidth / 2 - Math.min(0.03, width * 0.04);
    const skirtDepth = Math.max(0.02, 2 * (wheelZ - wheelWidth / 2) - 0.02);
    mesh.material('steel');
    mesh.box(length * 0.9, bodyBottom * 0.55, skirtDepth, {
      at: [0, bodyBottom * 0.725, 0],
    });

    // 적재면 — 미끄럼 방지 매트와 네 귀퉁이의 위치 결정 핀.
    mesh.material('rubber');
    mesh.box(length * 0.86, 0.02, bodyDepth * 0.86, {at: [0, height + 0.01, 0]});
    const pinR = Math.min(0.012, length * 0.02, width * 0.03);
    mesh.material('steel');
    for (const x of [length * 0.4, -length * 0.4]) {
      for (const z of [hz * 0.82, -hz * 0.82]) {
        mesh.cylinder(pinR, pinR, 0.016, {at: [x, height + 0.008, z], segments: 8});
      }
    }

    // 구동륜 넷. 축을 Z 로 눕혀야 +X 로 굴러간다. 외함 밑으로 아랫부분만 보이므로
    // 고무 원기둥과 강철 허브 둘이면 충분하다. 재질마다 따로 순회하는 이유는 재질이
    // 번갈아 바뀌면 드로우 그룹이 바퀴 수만큼 쪼개지기 때문이다.
    const wheelX = hx * 0.6;
    mesh.material('rubber');
    for (const x of [wheelX, -wheelX]) {
      for (const z of [wheelZ, -wheelZ]) {
        mesh.cylinder(wheelRadius, wheelRadius, wheelWidth, {
          at: [x, wheelRadius, z],
          rotation: {x: Math.PI / 2},
          segments: 14,
        });
      }
    }
    mesh.material('steel');
    for (const x of [wheelX, -wheelX]) {
      for (const z of [wheelZ, -wheelZ]) {
        mesh.cylinder(wheelRadius * 0.45, wheelRadius * 0.45, wheelWidth + 0.01, {
          at: [x, wheelRadius, z],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
    }

    // 충돌 범퍼 — 고무 띠에 노랑 사선 줄무늬. 앞이 두껍고 뒤가 얇은 것이 방향 표식
    // 노릇을 한다. 줄무늬는 범퍼 면에서 1 mm 띄워 같은 평면에 겹치지 않게 한다.
    // 범퍼 높이는 차체를 따라 자라다 멈춘다 — 실물 범퍼는 키 큰 AGV 에서도 발목 높이다.
    const bumperH = Math.min(bodyHeight * 0.45, 0.16);
    const bumperY = bodyBottom + Math.min(bodyHeight * 0.33, 0.11);
    const bumperD = bodyDepth * 0.94;
    const bumpers = [
      {x: hx + 0.025, t: 0.05, sign: 1},
      {x: -hx - 0.015, t: 0.03, sign: -1},
    ];
    mesh.material('rubber');
    for (const b of bumpers) {
      mesh.bevelBox(b.t, bumperH, bumperD, {
        at: [b.x, bumperY, 0],
        bevel: Math.min(0.012, b.t * 0.3, bumperH * 0.2),
      });
    }
    const tilt = 0.6;
    const stripeW = Math.min(0.025, bumperH * 0.25);
    const stripeL = (bumperH * 0.84) / Math.cos(tilt);
    const pitch = Math.max(0.06, stripeW * 2.6);
    // 기운 줄무늬가 범퍼 양 끝을 넘지 않을 만큼만 깐다.
    const reach = (stripeL * Math.sin(tilt) + stripeW * Math.cos(tilt)) / 2;
    const stripes = Math.max(1, Math.floor((bumperD - 2 * reach - 0.02) / pitch) + 1);
    mesh.material('warning');
    for (const b of bumpers) {
      for (let i = 0; i < stripes; i++) {
        const z = (i - (stripes - 1) / 2) * pitch;
        mesh.box(0.004, stripeL, stripeW, {
          at: [b.x + b.sign * (b.t / 2 + 0.001), bumperY, z],
          rotation: {x: tilt},
        });
      }
    }

    // 앞 안전 스캐너 창 — 범퍼 위 검은 띠. 라이다를 끈 사양에서도 앞을 가리킨다.
    mesh.material('rubber');
    mesh.box(0.006, Math.max(0.01, bodyHeight * 0.16), bodyDepth * 0.5, {
      at: [hx + 0.002, bodyBottom + bodyHeight * 0.72, 0],
    });

    // 상태 LED 띠 — 양 옆과 뒤. 외함 면에서 띄워 붙인다.
    const ledH = Math.max(0.006, Math.min(0.014, bodyHeight * 0.06));
    const ledY = bodyBottom + bodyHeight * 0.72;
    mesh.material('led');
    for (const z of [hz + 0.002, -hz - 0.002]) {
      mesh.box(length * 0.6, ledH, 0.004, {at: [0, ledY, z]});
    }
    mesh.box(0.004, ledH, bodyDepth * 0.5, {at: [-hx - 0.002, ledY, 0]});

    // 비상정지 버튼 — 뒤 모서리 윗면. 모든 비상정지는 같은 적색이다.
    const stopR = Math.min(0.025, width * 0.04, length * 0.04);
    const stopX = -hx + Math.max(stopR * 1.6, bevel + stopR);
    const stopZ = hz - Math.max(stopR * 1.6, bevel + stopR);
    mesh.material('steel');
    mesh.box(stopR * 2.6, 0.006, stopR * 2.6, {at: [stopX, height + 0.003, stopZ]});
    mesh.material('signal');
    mesh.cylinder(stopR, stopR * 0.9, 0.012, {
      at: [stopX, height + 0.012, stopZ],
      segments: 12,
    });

    if (lidar) {
      // 라이다는 실제 제품 치수가 고정이라 차체 크기를 따라 키우지 않는다.
      const puckX = Math.max(0, hx - 0.11);
      mesh.material('steel').cylinder(0.055, 0.058, 0.03, {
        at: [puckX, height + 0.015, 0],
        segments: 16,
      });
      // 스캔 창만 유리로 두면 어느 방향을 보고 있는지가 한눈에 드러난다.
      mesh.material('glass').cylinder(0.05, 0.05, 0.035, {
        at: [puckX, height + 0.0475, 0],
        segments: 16,
        caps: false,
      });
      mesh.material('rubber').lathe(
        [
          [0.05, height + 0.065],
          [0.058, height + 0.067],
          [0.058, height + 0.077],
          [0.045, height + 0.083],
          [0, height + 0.083],
        ],
        {at: [puckX, 0, 0], segments: 16}
      );
    }

    return mesh.finish();
  },
};

export default agvCart;
