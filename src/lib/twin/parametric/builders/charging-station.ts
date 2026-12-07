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
 *
 * 모습: 공통 받침대 위에 밝은 판금 충전기가 베이마다 서고, 차양 덮개 · 검은 표시창 ·
 * 상태 LED 띠 · 옆면 통풍 루버 · 커넥터 홀더와 늘어진 케이블을 갖는다. 함체 앞에는
 * 노란 보호 기둥 둘, 바닥에는 노란 테두리 · 정지선과 고무 바퀴 멈춤턱이 있다.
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
    const plinthH = 0.1;
    const cabinetTop = plinthH + cabinetH;
    const cabinetX = -cabinetD / 2;
    const bayZ = (i: number) => -totalZ / 2 + stripeWidth * (i + 0.5);
    const cabW = stripeWidth * 0.5;

    const mesh = new MeshBuilder();

    // ── 바닥 ──────────────────────────────────────────────
    // 파킹 존 — 베이마다 한 칸. 노란 테두리 안이 차량 자리다. 선은 바닥면에서 2 mm
    // 띄워 같은 평면에 겹치지 않게 한다.
    mesh.material('floor');
    for (let i = 0; i < bays; i++) {
      mesh.box(parkDepth, 0.006, stripeWidth - 0.12, {
        at: [parkDepth / 2 + 0.1, 0.003, bayZ(i)],
      });
    }
    mesh.material('warning');
    for (let i = 0; i < bays; i++) {
      const cz = bayZ(i);
      for (const z of [cz + (stripeWidth - 0.12) / 2, cz - (stripeWidth - 0.12) / 2]) {
        mesh.box(parkDepth, 0.008, 0.08, {at: [parkDepth / 2 + 0.1, 0.004, z]});
      }
      mesh.box(0.08, 0.008, stripeWidth - 0.12, {at: [parkDepth + 0.1, 0.004, cz]});
      // 보호 기둥 — 함체 앞 양 모서리. 둥근 머리의 노란 기둥에 검은 띠를 두른다.
      for (const side of [1, -1]) {
        mesh.lathe(
          [
            [0, 0],
            [0.05, 0],
            [0.05, 0.84],
            [0.035, 0.89],
            [0, 0.9],
          ],
          {at: [0.22, 0, cz + side * cabW * 0.5], segments: 12}
        );
      }
    }

    // ── 받침대 · 덕트 ─────────────────────────────────────
    mesh.material('steel');
    mesh.bevelBox(cabinetD + 0.06, plinthH, totalZ, {
      at: [cabinetX, plinthH / 2, 0],
      bevel: 0.015,
    });
    // 케이블 트레이가 지나가는 상부 덕트 — 베이가 둘 이상일 때만 의미가 있다.
    // 함체 위 받침 브래킷에 얹힌다.
    if (bays > 1) {
      mesh.box(0.16, 0.12, totalZ - 0.1, {at: [cabinetX, cabinetTop + 0.14, 0]});
      for (let i = 0; i < bays; i++) {
        mesh.box(0.08, 0.05, 0.08, {at: [cabinetX, cabinetTop + 0.055, bayZ(i)]});
      }
    }

    // ── 충전기 함체 ───────────────────────────────────────
    for (let i = 0; i < bays; i++) {
      const cz = bayZ(i);
      // 차양 덮개 — 함체보다 조금 넓게 앞으로 내민다.
      mesh.bevelBox(cabinetD + 0.06, 0.04, cabW + 0.04, {
        at: [cabinetX + 0.02, cabinetTop + 0.02, cz],
        bevel: 0.012,
      });
      // 옆면 통풍 루버 — 양 옆 아래쪽의 가는 가로 날개.
      for (const side of [1, -1]) {
        for (let k = 0; k < 4; k++) {
          mesh.box(cabinetD * 0.55, 0.018, 0.012, {
            at: [cabinetX, plinthH + 0.18 + k * 0.05, cz + side * (cabW / 2 + 0.004)],
          });
        }
      }
      // 커넥터 홀더 — 앞면 옆쪽, 표시창보다 낮다.
      mesh.box(0.08, 0.14, 0.1, {
        at: [0.04, plinthH + cabinetH * 0.55, cz + cabW * 0.3],
      });
      // 케이블 글랜드 — 함체 앞 아랫단에서 케이블이 나오는 자리.
      mesh.cylinder(0.035, 0.035, 0.04, {
        at: [0.02, plinthH + 0.14, cz + cabW * 0.3],
        rotation: {z: Math.PI / 2},
        segments: 8,
      });
      // 표시창 테두리.
      mesh.box(0.012, 0.3, cabW * 0.68, {at: [0.006, plinthH + cabinetH * 0.74, cz]});
    }

    mesh.material('housing');
    for (let i = 0; i < bays; i++) {
      mesh.bevelBox(cabinetD, cabinetH, cabW, {
        at: [cabinetX, plinthH + cabinetH / 2, bayZ(i)],
        bevel: 0.025,
      });
    }

    // 표시창(검은 유리)과 상태 LED 띠.
    mesh.material('screen');
    for (let i = 0; i < bays; i++) {
      mesh.box(0.01, 0.24, cabW * 0.6, {
        at: [0.014, plinthH + cabinetH * 0.74, bayZ(i)],
      });
    }
    mesh.material('led');
    for (let i = 0; i < bays; i++) {
      mesh.box(0.006, cabinetH * 0.36, 0.02, {
        at: [0.003, plinthH + cabinetH * 0.42, bayZ(i) - cabW * 0.34],
      });
    }

    // 커넥터와 늘어진 케이블 — 홀더에 꽂힌 플러그에서 바닥 가까이 처졌다가 글랜드로
    // 돌아간다. 곧은 토막 둘이면 처진 고리로 읽힌다.
    mesh.material('rubber');
    for (let i = 0; i < bays; i++) {
      const z = bayZ(i) + cabW * 0.3;
      const plugY = plinthH + cabinetH * 0.55;
      mesh.box(0.06, 0.1, 0.06, {at: [0.1, plugY, z]});
      const sag: [number, number, number] = [0.24, plinthH + 0.12, z];
      mesh.cylinderBetween([0.1, plugY - 0.05, z], sag, 0.018, {segments: 8});
      mesh.cylinderBetween(sag, [0.04, plinthH + 0.14, z], 0.018, {segments: 8});
    }
    // 보호 기둥의 검은 띠와 바퀴 멈춤턱.
    for (let i = 0; i < bays; i++) {
      const cz = bayZ(i);
      for (const side of [1, -1]) {
        mesh.cylinder(0.052, 0.052, 0.1, {
          at: [0.22, 0.65, cz + side * cabW * 0.5],
          segments: 12,
          caps: false,
        });
      }
      // 정지 위치 — 앞바퀴를 여기 맞춘다.
      mesh.bevelBox(0.14, 0.06, stripeWidth * 0.4, {
        at: [0.55, 0.03, cz],
        bevel: 0.015,
      });
    }

    return mesh.finish();
  },
};

export default chargingStation;
