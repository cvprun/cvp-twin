import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {
  type Basis,
  eulerOf,
  rollBasis,
  spinBasis,
} from '@/lib/twin/parametric/builders/arm-chain';
import {bool, num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

const IDENTITY: Basis = {x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1]};

/** 테이블 좌표 → 월드. u 는 테이블 면의 가로, v 는 세로, w 는 축 방향 깊이. */
function onFace(origin: Vec3, b: Basis, u: number, v: number, w: number): Vec3 {
  return [
    origin[0] + b.x[0] * u + b.z[0] * v + b.y[0] * w,
    origin[1] + b.x[1] * u + b.z[1] * v + b.y[1] * w,
    origin[2] + b.x[2] * u + b.z[2] * v + b.y[2] * w,
  ];
}

/**
 * 용접 포지셔너(2축 — 틸트 + 테이블 회전).
 *
 * 자세 합성이 이 빌더의 전부다. 틸트는 **트러니언(세계 Z)** 둘레고, 회전은
 * **이미 기울어진 테이블 축** 둘레다. 둘을 오일러 각으로 직접 적으면 짐벌에 걸리므로
 * `arm-chain` 의 Basis 로 쌓고(`spinBasis` → `rollBasis`) `eulerOf` 로 되돌린다.
 *
 * 페이스플레이트 위 파트(T 슬롯·척 조)는 좌표를 테이블 기저로만 잡는다 — 그러면
 * 회전각이 위치에 저절로 반영되고, 파트마다 각도를 다시 계산할 자리가 없어진다.
 *
 * 페데스탈을 테이블 **옆**(-Z)에 세운 이유: 아래에 두면 90° 기울였을 때 테이블이
 * 제 기둥을 파고든다. 실물 헤드형 포지셔너도 같은 이유로 트러니언이 옆에 있다.
 *
 * 부위는 세 덩어리로 나뉜다 — 바닥에 남는 것(베이스 · 페데스탈 · 조작반 · 틸트 구동 · 섹터 기어),
 * 기울기만 따르는 것(틸트 암 · 회전 구동), 기울기와 회전을 다 따르는 것(페이스플레이트 · T 슬롯 ·
 * 척 · 영점 표시). `warning` 은 영점 표시에만 쓴다 — 시험이 그 무게중심으로 회전을 읽는다.
 */
const weldingPositioner: ParametricBuilder = {
  id: 'welding-positioner',
  nameKey: 'weldingPositioner',
  category: 'machine',
  tags: ['welding', 'positioner', 'turntable', 'fixture', 'rotate'],
  anim: [
    {name: 'tilt', kind: 'joint'},
    {name: 'rotate', kind: 'joint'},
  ],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.2,
      min: 0.4,
      max: 3,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.9,
      min: 0.4,
      max: 2.2,
      step: 0.05,
      unit: 'm',
    },
    tilt: {
      kind: 'number',
      labelKey: 'tilt',
      default: 30,
      min: 0,
      max: 135,
      step: 5,
      unit: 'deg',
    },
    rotate: {
      kind: 'number',
      labelKey: 'rotate',
      default: 0,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
    chuck: {kind: 'boolean', labelKey: 'chuck', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.2);
    const height = num(params.height, 0.9);
    const tilt = num(params.tilt, 30) * RAD;
    const rotate = num(params.rotate, 0) * RAD;
    const chuck = bool(params.chuck, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    // 90° 기울이면 테이블이 반지름만큼 아래로 내려온다. 피벗을 그보다 낮게 두면
    // 어떤 파라미터 조합으로도 바닥을 뚫는다 — 파라미터가 아니라 여기서 막는다.
    const pivotY = Math.max(height, r + 0.3);
    const pedZ = -(r + 0.32);
    const plateT = Math.max(0.06, r * 0.09);

    // 틸트 → 테이블 회전 순서로 쌓는다. spinBasis 는 로컬 +Z(=세계 Z, 트러니언
    // 축) 둘레라 축을 +X 쪽으로 눕히고, rollBasis 는 그렇게 기운 +Y 둘레를 돈다.
    const tilted = spinBasis(IDENTITY, -tilt);
    const table = rollBasis(tilted, rotate);
    const tiltRot = eulerOf(tilted);
    const faceRot = eulerOf(table);
    const pivot: Vec3 = [0, pivotY, 0];
    const pedFace = pedZ + 0.35;

    // 베이스 — 앵커 볼트로 바닥에 박힌 강판.
    mesh.material('steel');
    mesh.bevelBox(0.9, 0.12, 1.1, {at: [0, 0.06, pedZ], bevel: 0.02});
    mesh.material('chrome');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.cylinder(0.025, 0.025, 0.03, {
          at: [sx * 0.37, 0.135, pedZ + sz * 0.47],
          segments: 6,
        });
      }
    }

    // 페데스탈 — 모서리를 깎은 기둥과 머리 캡. 옆(+X)에 조작반, 뒤(-Z)에 틸트 구동 전동기.
    mesh.material('accent');
    mesh.bevelBox(0.62, pivotY - 0.12, 0.7, {
      at: [0, (pivotY + 0.12) / 2 - 0.06, pedZ],
      bevel: 0.03,
    });
    mesh.material('steel');
    mesh.bevelBox(0.7, 0.14, 0.78, {at: [0, pivotY - 0.07, pedZ], bevel: 0.02});
    // 점검 덮개 — 옆면의 볼트 박힌 판.
    mesh.material('accent');
    mesh.box(0.008, (pivotY - 0.12) * 0.5, 0.44, {
      at: [-0.314, 0.12 + (pivotY - 0.12) * 0.4, pedZ],
    });
    // 조작반 — 표시등과 비상정지.
    const panelY = Math.min(pivotY - 0.3, 0.75);
    mesh.material('housing');
    mesh.box(0.04, 0.2, 0.26, {at: [0.33, panelY, pedZ]});
    mesh.material('led');
    mesh.box(0.01, 0.025, 0.025, {at: [0.354, panelY + 0.05, pedZ - 0.06]});
    mesh.material('signal');
    mesh.cylinder(0.03, 0.026, 0.03, {
      at: [0.365, panelY - 0.03, pedZ + 0.05],
      rotation: {z: Math.PI / 2},
      segments: 10,
    });
    // 틸트 구동 — 페데스탈 뒤에 눕힌 전동기와 감속기.
    const driveY = Math.max(0.3, pivotY * 0.55);
    mesh.material('steel');
    mesh.bevelBox(0.3, 0.26, 0.12, {at: [0, driveY, pedZ - 0.41], bevel: 0.02});
    mesh.material('housing');
    mesh.lathe(
      [
        [0, -0.13],
        [0.08, -0.13],
        [0.085, -0.11],
        [0.085, 0.11],
        [0.07, 0.14],
        [0, 0.14],
      ],
      {at: [0.06, driveY + 0.25, pedZ - 0.41], segments: 14}
    );

    // 트러니언 — 페데스탈 앞면의 베어링 하우징과 그 안을 지나는 축.
    mesh.material('steel');
    mesh.cylinder(0.2, 0.2, 0.08, {
      at: [0, pivotY, pedFace + 0.04],
      rotation: {x: Math.PI / 2},
      segments: 18,
    });
    mesh.material('chrome');
    mesh.cylinder(0.11, 0.11, Math.abs(pedFace) + 0.02, {
      at: [0, pivotY, pedFace / 2],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });

    // 틸트 구동 섹터 기어 — 각도가 어디까지 열리는지 눈에 남는 부품이다.
    mesh.material('steel');
    mesh.arcBand(r * 0.5, r * 0.66, 0.06, 135, {
      at: [0, pivotY, pedFace + 0.11],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });

    // 틸트 암 — 트러니언에서 테이블 밑으로 뻗어 회전 구동부를 받는다. 기울기만 따르고 테이블
    // 회전은 따르지 않는다.
    const armU = Math.max(0.3, r * 0.5);
    const armW = Math.max(0.2, r * 0.3);
    const armFrom = pedFace + 0.08;
    const armLen = Math.max(0.06, -armFrom + armU * 0.4);
    mesh.material('accent');
    mesh.bevelBox(armU, armW, armLen, {
      at: onFace(pivot, tilted, 0, armFrom + armLen / 2, -0.06),
      rotation: tiltRot,
      bevel: 0.02,
    });
    // 회전 구동 — 허브 뒤의 감속기와 나란히 붙은 전동기.
    mesh.material('steel');
    mesh.cylinder(armU * 0.36, armU * 0.36, 0.1, {
      at: onFace(pivot, tilted, 0, 0, -0.06 - armW / 2 - 0.05),
      rotation: tiltRot,
      segments: 14,
    });
    mesh.material('housing');
    mesh.cylinder(0.06, 0.06, 0.16, {
      at: onFace(pivot, tilted, armU * 0.3, armU * 0.2, -0.06 - armW / 2 - 0.08),
      rotation: tiltRot,
      segments: 12,
    });

    // 허브 → 페이스플레이트. 축 방향 깊이(w)만 다른 같은 좌표계 위에 얹는다.
    mesh.material('steel');
    mesh.cylinder(r * 0.34, r * 0.4, 0.22, {
      at: onFace(pivot, table, 0, 0, 0.11),
      rotation: faceRot,
      segments: 16,
    });
    // 페이스플레이트 — 가공면(metal)과 브랜드색 테두리. 테두리는 가공면보다 살짝 낮게 둘러 윗면이
    // 겹치지 않는다.
    mesh.material('metal');
    mesh.cylinder(r - 0.012, r - 0.012, plateT, {
      at: onFace(pivot, table, 0, 0, 0.22 + plateT / 2),
      rotation: faceRot,
      segments: 28,
    });
    mesh.material('accent');
    mesh.cylinder(r, r, plateT * 0.8, {
      at: onFace(pivot, table, 0, 0, 0.22 + plateT * 0.4),
      rotation: faceRot,
      segments: 28,
    });

    const faceW = 0.22 + plateT;

    // T 슬롯 — 면 위 좌표로만 잡으면 회전각이 저절로 따라온다. 상자는 앞뒤가
    // 같으므로 0°/60°/120° 셋이면 여섯 갈래가 다 그려진다(180°를 더 그리면 같은 면이
    // 겹쳐 z-fighting 이 난다).
    mesh.material('steel');
    for (let i = 0; i < 3; i++) {
      const slotRot = eulerOf(rollBasis(table, (i * Math.PI) / 3));
      mesh.box(r * 0.08, 0.008, r * 1.76, {
        at: onFace(pivot, table, 0, 0, faceW + 0.002),
        rotation: slotRot,
      });
    }

    if (chuck) {
      // 3조 척 — 가운데 몸통과 반지름 방향으로 선 계단형 조 셋. 각 조는 제 각도만큼 더 돌린 기저를
      // 쓰므로 날이 반지름 방향으로 선다 — 테이블 기저를 그대로 쓰면 조가 전부 같은 방향을 본다.
      //
      // `rollBasis(b, a)` 의 **z 축**이 각 a 의 반지름 방향이다(x 축이 아니다).
      // 그래서 조의 긴 변은 로컬 Z 로 잡는다 — 헷갈려 X 로 잡으면 조가 접선
      // 방향으로 누워, 회전시켜도 도는 것처럼 보이지 않는다.
      const bodyR = r * 0.44;
      const bodyT = Math.max(0.06, r * 0.12);
      mesh.material('steel');
      mesh.cylinder(bodyR, bodyR, bodyT, {
        at: onFace(pivot, table, 0, 0, faceW + bodyT / 2),
        rotation: faceRot,
        segments: 20,
      });
      mesh.material('chrome');
      mesh.cylinder(bodyR * 0.3, bodyR * 0.3, bodyT + 0.01, {
        at: onFace(pivot, table, 0, 0, faceW + bodyT / 2),
        rotation: faceRot,
        segments: 12,
      });
      const top = faceW + bodyT;
      for (let i = 0; i < 3; i++) {
        const angle = (i * Math.PI * 2) / 3;
        const jaw = rollBasis(table, angle);
        const jawRot = eulerOf(jaw);
        const radial = (k: number): [number, number] => [
          Math.sin(angle) * r * k,
          Math.cos(angle) * r * k,
        ];
        // rollBasis 의 z 축이 반지름 방향이라 onFace 의 (u, v) 로는 (sin, cos) 이 된다.
        const [u0, v0] = radial(0.3);
        const [u1, v1] = radial(0.35);
        const jawT = Math.max(0.04, r * 0.08);
        mesh.material('chrome');
        mesh.box(r * 0.15, jawT, r * 0.3, {
          at: onFace(pivot, table, u0, v0, top + jawT / 2),
          rotation: jawRot,
        });
        mesh.box(r * 0.15, jawT, r * 0.15, {
          at: onFace(pivot, table, u1, v1, top + jawT * 1.5),
          rotation: jawRot,
        });
      }
    }

    // 영점 표시 — 회전각을 눈으로 읽는 눈금이다. 조를 끄면 이것만 남는다.
    mesh.material('warning');
    mesh.box(r * 0.3, 0.03, r * 0.12, {
      at: onFace(pivot, table, r * 0.82, 0, faceW + 0.02),
      rotation: faceRot,
    });

    return mesh.finish();
  },
};

export default weldingPositioner;
