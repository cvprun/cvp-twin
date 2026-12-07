import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * AGV · 지게차 충전 스테이션.
 *
 * 충전기 함체가 뒤(−X)에 서고 차량이 서는 자리가 앞(+X)에 칠해진다 — 진입
 * 방향이 +X 규약과 반대인 이유는, 차량이 이 에셋을 **바라보고** 들어오기
 * 때문이다. 베이 수만큼 옆(Z)으로 늘어난다.
 *
 * 충전 상태(대기·충전 중·고장)를 파라미터로 두지 않았다. 그건 바인딩이 칠하는
 * 값이고, 파라미터로 두면 화면의 색과 데이터의 색이 서로 다른 말을 하게 된다.
 */
const chargingStation: ParametricBuilder = {
  id: 'charging-station',
  nameKey: 'chargingStation',
  category: 'infrastructure',
  tags: ['charging', 'agv', 'forklift', 'battery', 'station'],
  params: {
    bays: {kind: 'integer', labelKey: 'bays', default: 2, min: 1, max: 6},
    stripeWidth: {
      kind: 'number',
      labelKey: 'stripeWidth',
      default: 1.4,
      min: 0.9,
      max: 2.5,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const bays = Math.min(6, int(params.bays, 2));
    const stripeWidth = num(params.stripeWidth, 1.4);

    const cabinetD = 0.42;
    const cabinetH = 1.35;
    const parkDepth = 1.8;
    const totalZ = bays * stripeWidth;

    const mesh = new MeshBuilder();

    // 바닥 파킹 존 — 베이마다 한 칸. 노란 테두리 안이 차량 자리다.
    for (let i = 0; i < bays; i++) {
      const cz = -totalZ / 2 + stripeWidth * (i + 0.5);
      mesh.material('floor');
      mesh.box(parkDepth, 0.006, stripeWidth - 0.12, {
        at: [parkDepth / 2 + 0.1, 0.003, cz],
      });
      mesh.material('warning');
      for (const z of [cz + (stripeWidth - 0.12) / 2, cz - (stripeWidth - 0.12) / 2]) {
        mesh.box(parkDepth, 0.008, 0.08, {at: [parkDepth / 2 + 0.1, 0.004, z]});
      }
      mesh.box(0.08, 0.008, stripeWidth - 0.12, {
        at: [parkDepth + 0.1, 0.004, cz],
      });
      // 정지 위치 표시 — 앞바퀴를 여기 맞춘다.
      mesh.box(0.12, 0.01, stripeWidth * 0.4, {at: [0.55, 0.005, cz]});
    }

    // 충전기 함체 — 베이마다 하나씩, 공통 백플레이트 위에 선다.
    mesh.material('frame');
    mesh.box(cabinetD + 0.06, 0.1, totalZ, {at: [-cabinetD / 2, 0.05, 0]});
    for (let i = 0; i < bays; i++) {
      const cz = -totalZ / 2 + stripeWidth * (i + 0.5);
      mesh.material('accent');
      mesh.box(cabinetD, cabinetH, stripeWidth * 0.5, {
        at: [-cabinetD / 2, 0.1 + cabinetH / 2, cz],
      });
      // 표시 패널과 상태등.
      mesh.material('glass');
      mesh.box(0.03, 0.22, stripeWidth * 0.3, {
        at: [0.015, 0.1 + cabinetH * 0.72, cz],
      });
      mesh.material('warning');
      mesh.cylinder(0.045, 0.045, 0.07, {
        at: [-cabinetD / 2, 0.1 + cabinetH + 0.035, cz],
        segments: 10,
      });

      // 충전 케이블 — 릴에서 커넥터 홀더까지. 늘어진 곡선 대신 세 토막으로 꺾어
      // 표현한다(곡선 하나를 위해 압출 단면을 도입할 만큼 눈에 띄는 파트가 아니다).
      mesh.material('metal');
      mesh.cylinder(0.09, 0.09, 0.12, {
        at: [0.02, 0.1 + cabinetH * 0.5, cz + stripeWidth * 0.22],
        rotation: {x: Math.PI / 2},
        segments: 12,
      });
      mesh.material('rubber');
      mesh.cylinder(0.022, 0.022, 0.5, {
        at: [0.16, 0.1 + cabinetH * 0.45, cz + stripeWidth * 0.22],
        rotation: {z: 0.5},
        segments: 8,
      });
      mesh.cylinder(0.022, 0.022, 0.3, {
        at: [0.34, 0.1 + cabinetH * 0.2, cz + stripeWidth * 0.22],
        rotation: {z: Math.PI / 2 - 0.3},
        segments: 8,
      });
      mesh.material('accent');
      mesh.box(0.14, 0.1, 0.09, {
        at: [0.44, 0.1 + cabinetH * 0.12, cz + stripeWidth * 0.22],
      });
    }

    // 케이블 트레이가 지나가는 상부 덕트 — 베이가 둘 이상일 때만 의미가 있다.
    if (bays > 1) {
      mesh.material('metal');
      mesh.box(0.16, 0.12, totalZ - 0.1, {
        at: [-cabinetD / 2, 0.1 + cabinetH + 0.14, 0],
      });
    }

    return mesh.finish();
  },
};

export default chargingStation;
