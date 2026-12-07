import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {PATROL_PARAMS, bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 저상형 AGV / AMR 대차.
 *
 * 진행 방향이 +X, 폭이 Z, 바닥이 y = 0 인 공통 규약을 따른다. AGV 는 경로를 따라
 * 움직이는 물건이라 뷰어가 진행도(position)를 걸었을 때 앞이 어느 쪽인지 지오메트리만
 * 보고 알 수 있어야 한다 — 라이다와 두꺼운 범퍼를 +X 끝에 몰아둔 이유다.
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
    // 차체는 바퀴 지름보다 낮게 얹는다. 바퀴 윗부분이 차체에 묻혀야 실제 저상형
    // AGV 처럼 읽히고, 단순히 올려놓으면 장난감 자동차가 된다.
    const bodyBottom = wheelRadius * 1.15;
    const bodyHeight = height - bodyBottom;
    const bodyDepth = width - wheelWidth * 0.9;
    const chamfer = Math.min(0.1, bodyHeight * 0.3, length * 0.15);
    const hy = bodyHeight / 2;

    // 차체. 모서리를 자른 팔각 단면을 Z 로 압출한다 — 상자로 두면 옆의 파렛트나
    // 제어반과 실루엣이 구분되지 않는다.
    mesh.material('accent').extrude(
      [
        [-hx + chamfer, -hy],
        [hx - chamfer, -hy],
        [hx, -hy + chamfer],
        [hx, hy - chamfer],
        [hx - chamfer, hy],
        [-hx + chamfer, hy],
        [-hx, hy - chamfer],
        [-hx, -hy + chamfer],
      ],
      bodyDepth,
      {at: [0, bodyBottom + hy, 0]}
    );

    // 적재면. 짐이 미끄러지지 않게 깔린 논슬립 매트다.
    mesh.material('rubber').box(length * 0.86, 0.02, bodyDepth * 0.86, {
      at: [0, height + 0.01, 0],
    });

    // 구동륜 넷. 축을 Z 로 눕혀야 +X 로 굴러간다. 타이어와 허브를 따로 순회하는 이유는
    // 재질이 번갈아 바뀌면 드로우 그룹이 바퀴 수만큼 쪼개지기 때문이다.
    const wheelZ = width / 2 - wheelWidth / 2;
    const wheelX = hx * 0.6;
    mesh.material('rubber');
    for (const x of [wheelX, -wheelX]) {
      for (const z of [wheelZ, -wheelZ]) {
        mesh.cylinder(wheelRadius, wheelRadius, wheelWidth, {
          at: [x, wheelRadius, z],
          rotation: {x: Math.PI / 2},
          segments: 16,
        });
      }
    }
    // 허브는 타이어보다 조금 넓게 빼야 옆에서도 바퀴로 읽힌다.
    mesh.material('metal');
    for (const x of [wheelX, -wheelX]) {
      for (const z of [wheelZ, -wheelZ]) {
        mesh.cylinder(wheelRadius * 0.42, wheelRadius * 0.42, wheelWidth + 0.012, {
          at: [x, wheelRadius, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
      }
    }

    // 경고 띠. 모따기 사이의 평평한 구간에만 얹히도록 높이를 차체 중앙에 맞춘다.
    const stripeHeight = bodyHeight * 0.3;
    const stripeY = bodyBottom + hy;
    mesh.material('warning');
    for (const z of [bodyDepth / 2 + 0.006, -bodyDepth / 2 - 0.006]) {
      mesh.box(length * 0.94, stripeHeight, 0.012, {at: [0, stripeY, z]});
    }
    for (const x of [hx + 0.006, -hx - 0.006]) {
      mesh.box(0.012, stripeHeight, bodyDepth * 0.9, {at: [x, stripeY, 0]});
    }

    // 충돌 범퍼. 앞이 두껍고 뒤가 얇은 것이 방향 표식 노릇을 한다.
    mesh.material('rubber');
    mesh.box(0.05, bodyHeight * 0.45, bodyDepth * 0.94, {
      at: [hx + 0.025, bodyBottom + bodyHeight * 0.35, 0],
    });
    mesh.box(0.03, bodyHeight * 0.45, bodyDepth * 0.94, {
      at: [-hx - 0.015, bodyBottom + bodyHeight * 0.35, 0],
    });

    // 후방 상태등.
    mesh.material('accent').box(0.03, 0.04, bodyDepth * 0.5, {
      at: [-hx - 0.01, Math.max(stripeY, height - 0.05), 0],
    });

    if (lidar) {
      // 라이다는 실제 제품 치수가 고정이라 차체 크기를 따라 키우지 않는다.
      const puckX = Math.max(0, hx - 0.11);
      mesh.material('metal').cylinder(0.055, 0.055, 0.03, {
        at: [puckX, height + 0.015, 0],
        segments: 14,
      });
      // 스캔 창만 유리로 두면 어느 방향을 보고 있는지가 한눈에 드러난다.
      mesh.material('glass').cylinder(0.05, 0.05, 0.035, {
        at: [puckX, height + 0.048, 0],
        segments: 14,
        caps: false,
      });
      mesh.material('metal').cylinder(0.058, 0.058, 0.018, {
        at: [puckX, height + 0.074, 0],
        segments: 14,
      });
    }

    return mesh.finish();
  },
};

export default agvCart;
