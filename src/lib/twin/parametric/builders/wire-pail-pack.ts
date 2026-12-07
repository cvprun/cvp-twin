import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/** 팔레트 높이(m). 드럼은 출하 때 묶인 낮은 팔레트에 앉은 채로 쓴다. */
const PALLET_H = 0.058;

/**
 * 용접 와이어 페일 팩(드럼 포장).
 *
 * 도면의 Pail Pack(Ø600 × H1200, 100 kg)이다. 드럼 자체는 규격품이라 지름·높이만
 * 파라미터고, 여러 통을 쓰는 현장을 위해 +X 로 나열한다.
 *
 * 원뿔 후드와 콘딧이 없으면 평범한 드럼통과 구별되지 않는다 — 와이어가 위로 뽑혀
 * 나가는 물건이라는 것이 이 둘로만 읽힌다. 드럼은 상하 테(후프) · 인쇄 띠 · 앞(+Z)
 * 라벨을 두르고, 출하 때의 나무 팔레트에 앉아 있다. 팔레트의 앞뒤 길이는 예전 경계 상자
 * 깊이(지름의 1.25 배)를 그대로 잇는다.
 */
const wirePailPack: ParametricBuilder = {
  id: 'wire-pail-pack',
  nameKey: 'wirePailPack',
  category: 'storage',
  tags: ['welding', 'wire', 'pail', 'drum', 'consumable'],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.6,
      min: 0.3,
      max: 1,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.2,
      min: 0.5,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    count: {kind: 'integer', labelKey: 'count', default: 2, min: 1, max: 6},
    hood: {kind: 'boolean', labelKey: 'hood', default: true},
    conduit: {kind: 'boolean', labelKey: 'conduit', default: true},
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 0.6);
    const height = num(params.height, 1.2);
    const count = Math.min(6, int(params.count, 2));
    const hood = bool(params.hood, true);
    const conduit = bool(params.conduit, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const pitch = diameter + 0.08;
    const first = -((count - 1) * pitch) / 2;
    const base = PALLET_H;
    // `height` 는 팔레트까지 친 포장의 높이다. 맨 드럼(후드 · 콘딧 없음)의 경계 높이가 곧 이 값이라
    // 배치 간격이 파라미터 그대로 읽힌다.
    const drumH = Math.max(0.1, height - base);
    const palletX = pitch - 0.05;
    const palletZ = diameter * 1.25 + 0.017;
    // 라벨은 동체를 따라 휘는 띠라 앞(+Z)을 중심으로 돌려 둔다.
    const labelArc = 44;
    const labelTurn = -((90 - labelArc / 2) * Math.PI) / 180;

    for (let i = 0; i < count; i++) {
      const cx = first + i * pitch;

      // 나무 팔레트 — 받침목 셋 위에 상판 넷.
      mesh.material('wood');
      for (const fx of [-0.42, 0, 0.42]) {
        mesh.box(palletX * 0.14, base - 0.018, palletZ, {
          at: [cx + fx * palletX, (base - 0.018) / 2, 0],
        });
      }
      for (let k = 0; k < 4; k++) {
        mesh.box(palletX, 0.018, palletZ * 0.2, {
          at: [cx, base - 0.009, -palletZ * 0.4 + (k * palletZ * 0.8) / 3],
        });
      }

      // 드럼 동체 · 상하 테 · 가운데 테. 테가 없으면 매끈한 원통이라 종이통으로 보인다.
      mesh.material('housing');
      mesh.cylinder(r, r, drumH, {at: [cx, base + drumH / 2, 0], segments: 20});
      mesh.material('steel');
      for (const t of [0.015, 0.5, 0.985]) {
        mesh.cylinder(r + 0.01, r + 0.01, Math.min(0.04, drumH * 0.04), {
          at: [cx, base + drumH * t, 0],
          segments: 20,
          caps: false,
        });
      }
      // 인쇄 띠 — 제조사 색. 위쪽 반에 넓게 두른다.
      mesh.material('accent');
      mesh.cylinder(r + 0.003, r + 0.003, drumH * 0.16, {
        at: [cx, base + drumH * 0.76, 0],
        segments: 20,
        caps: false,
      });
      // 앞 라벨 — 규격 · 무게를 적는 흰 띠. 어느 면이 앞인지도 알린다.
      mesh.material('paint');
      mesh.arcBand(r, r + 0.005, drumH * 0.18, labelArc, {
        at: [cx, base + drumH * 0.36, 0],
        rotation: {y: labelTurn},
        segments: 4,
      });
      // 라벨 글자 줄 둘 — 흰 띠가 동체와 같은 밝기라 줄이 있어야 라벨로 읽힌다.
      mesh.material('steel');
      for (const [dy, arc] of [
        [0.04, 30],
        [-0.02, 22],
      ] as const) {
        mesh.arcBand(r + 0.005, r + 0.007, drumH * 0.014, arc, {
          at: [cx, base + drumH * (0.36 + dy), 0],
          rotation: {y: -((90 - arc / 2) * Math.PI) / 180},
          segments: 3,
        });
      }

      const lidY = base + drumH;
      if (hood) {
        // 분배 후드 — 뚜껑 테에 물린 원뿔. 아래 깃이 테를 덮어 둘이 이어져 보인다.
        const hoodH = r * 1.1;
        mesh.material('warning');
        mesh.lathe(
          [
            [r + 0.012, lidY - 0.02],
            [r + 0.012, lidY + 0.03],
            [r * 0.92, lidY + 0.04],
            [r * 0.3, lidY + hoodH * 0.94],
            [r * 0.18, lidY + hoodH],
            [0, lidY + hoodH],
          ],
          {at: [cx, 0, 0], segments: 20, crease: 30}
        );
        mesh.material('steel');
        mesh.cylinder(r * 0.2, r * 0.2, 0.05, {
          at: [cx, lidY + hoodH + 0.02, 0],
          segments: 12,
        });
      } else {
        // 후드가 없으면 뚜껑이 보인다.
        mesh.material('steel');
        mesh.cylinder(r * 0.99, r * 0.99, 0.012, {
          at: [cx, lidY + 0.006, 0],
          segments: 20,
        });
      }

      if (conduit) {
        // 와이어 콘딧 — 후드 꼭대기에서 뽑혀 올라 +X 로 꺾인다. 굽힘은 토러스 호 하나라 관이 끊기지
        // 않는다. 굽힘 중심은 직관이 끝나는 점의 **옆**이다.
        const top = lidY + (hood ? r * 1.1 + 0.04 : 0.03);
        const rise = 0.3;
        const bend = 0.18;
        const tube = 0.022;
        mesh.material('chrome');
        mesh.cylinder(tube * 1.5, tube * 1.5, 0.05, {
          at: [cx, top + 0.025, 0],
          segments: 8,
        });
        mesh.material('rubber');
        mesh.cylinder(tube, tube, rise, {
          at: [cx, top + rise / 2, 0],
          segments: 8,
          caps: false,
        });
        mesh.torus(bend, tube, {
          at: [cx + bend, top + rise, 0],
          rotation: {x: -Math.PI / 2, y: Math.PI},
          arc: 90,
          segments: 6,
          tubeSegments: 8,
        });
        mesh.cylinder(tube, tube, 0.04, {
          at: [cx + bend + 0.02, top + rise + bend, 0],
          rotation: {z: Math.PI / 2},
          segments: 8,
        });
      }
    }

    return mesh.finish();
  },
};

export default wirePailPack;
