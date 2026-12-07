import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 집진기(백하우스 + 사이클론).
 *
 * 위가 각진 여과실, 아래가 원뿔 호퍼, 옆으로 흡입 덕트가 붙는 형상이다.
 * 팬은 돌지 않는다 — 뷰어가 `spin` 채널을 소비하지 않아 회전 연출이 불가능하고,
 * 임의로 다른 채널에 얹으면 화면이 데이터와 다른 말을 하게 된다.
 */
const dustCollector: ParametricBuilder = {
  id: 'dust-collector',
  nameKey: 'dustCollector',
  category: 'machine',
  tags: ['dust', 'collector', 'baghouse', 'cyclone', 'ventilation'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 3.6,
      min: 2,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.2,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const height = num(params.height, 3.6);
    const diameter = num(params.diameter, 1.2);

    const r = diameter / 2;
    const legH = height * 0.22;
    const coneH = height * 0.2;
    const bodyH = height * 0.44;
    const capH = height * 0.14;
    const coneY = legH + coneH / 2;
    const bodyY = legH + coneH + bodyH / 2;

    const mesh = new MeshBuilder();

    // 다리 넷 — 원뿔 아래에 드럼이 들어가야 하므로 안쪽이 비어 있다.
    mesh.material('frame');
    for (let i = 0; i < 4; i++) {
      const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
      const x = Math.cos(a) * r * 0.92;
      const z = Math.sin(a) * r * 0.92;
      mesh.box(0.09, legH, 0.09, {at: [x, legH / 2, z]});
      mesh.material('metal');
      mesh.box(0.18, 0.02, 0.18, {at: [x, 0.01, z]});
      mesh.material('frame');
    }
    // 다리를 묶는 링.
    mesh.material('metal');
    mesh.arcBand(r * 0.86, r * 0.96, 0.05, 360, {
      at: [0, legH * 0.5, 0],
      segments: 20,
    });

    // 원뿔 호퍼와 배출구 — 모인 분진이 여기로 떨어진다.
    mesh.material('accent');
    mesh.cylinder(r, r * 0.2, coneH, {at: [0, coneY, 0], segments: 20, caps: false});
    mesh.material('metal');
    mesh.cylinder(r * 0.2, r * 0.22, legH * 0.4, {
      at: [0, legH + legH * 0.2, 0],
      segments: 14,
    });
    // 수거 드럼 — 아래에 놓이는 것이 이 설비의 운전 상태다.
    mesh.material('frame');
    mesh.cylinder(r * 0.42, r * 0.42, legH * 0.66, {
      at: [0, (legH * 0.66) / 2, 0],
      segments: 16,
    });

    // 여과실(백하우스) — 원통 몸통과 점검 도어.
    mesh.material('accent');
    mesh.cylinder(r, r, bodyH, {at: [0, bodyY, 0], segments: 20, caps: false});
    mesh.material('metal');
    mesh.box(r * 0.9, bodyH * 0.5, 0.04, {at: [0, bodyY, r * 0.98]});
    for (const y of [bodyY - bodyH * 0.35, bodyY + bodyH * 0.35]) {
      mesh.arcBand(r, r * 1.05, 0.05, 360, {at: [0, y, 0], segments: 20});
    }

    // 상부 캡과 청정공기 배기.
    mesh.material('frame');
    mesh.cylinder(r * 0.86, r, capH, {
      at: [0, legH + coneH + bodyH + capH / 2, 0],
      segments: 20,
    });
    mesh.material('metal');
    mesh.cylinder(r * 0.34, r * 0.34, height * 0.16, {
      at: [0, height + height * 0.08 - capH * 0.2, 0],
      segments: 14,
    });

    // 흡입 덕트 — 접선 방향으로 몸통에 붙는다(사이클론의 원리 그 자체다).
    mesh.material('metal');
    mesh.cylinder(r * 0.28, r * 0.28, diameter * 1.3, {
      at: [-r * 0.9, bodyY + bodyH * 0.28, 0],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    mesh.cylinder(r * 0.3, r * 0.3, height * 0.3, {
      at: [-r - diameter * 0.6, bodyY + bodyH * 0.28 - height * 0.15, 0],
      segments: 12,
      caps: false,
    });

    return mesh.finish();
  },
};

export default dustCollector;
