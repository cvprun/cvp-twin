import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 유입식 변압기.
 *
 * 본체 탱크 · 방열 핀 · 부싱 · 방유제(오일 팬)가 이 설비의 네 부분이고, 넷 다
 * 배치에서 의미가 있다 — 방열 핀은 이격 거리를, 부싱은 상부 여유를, 방유제는
 * 바닥 면적을 차지한다. 그래서 장식이 아니라 치수의 일부로 그린다.
 */
const transformer: ParametricBuilder = {
  id: 'transformer',
  nameKey: 'transformer',
  category: 'machine',
  tags: ['transformer', 'electrical', 'substation', 'power', 'utility'],
  params: {
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    bushings: {kind: 'integer', labelKey: 'bushings', default: 3, min: 2, max: 6},
  },
  build(params: ParamValues) {
    const size = num(params.size, 1.8);
    const bushings = Math.min(6, int(params.bushings, 3));

    const tankW = size;
    const tankD = size * 0.62;
    const tankH = size * 0.78;
    const padH = 0.12;
    const finD = size * 0.16;

    const mesh = new MeshBuilder();

    // 방유제 패드 — 기름이 새면 여기 고인다. 탱크보다 넓은 것이 이 설비의
    // 실제 점유 면적이다.
    mesh.material('floor');
    mesh.box(tankW + finD * 2 + 0.5, 0.06, tankD + 0.6, {at: [0, 0.03, 0]});
    mesh.material('frame');
    for (const sz of [1, -1]) {
      mesh.box(tankW + finD * 2 + 0.5, padH, 0.1, {
        at: [0, padH / 2, sz * ((tankD + 0.6) / 2 - 0.05)],
      });
    }
    for (const sx of [1, -1]) {
      mesh.box(0.1, padH, tankD + 0.6, {
        at: [sx * ((tankW + finD * 2 + 0.5) / 2 - 0.05), padH / 2, 0],
      });
    }

    // 본체 탱크와 상부 커버.
    mesh.material('accent');
    mesh.box(tankW, tankH, tankD, {at: [0, padH + tankH / 2, 0]});
    mesh.material('metal');
    mesh.box(tankW * 1.03, 0.08, tankD * 1.03, {
      at: [0, padH + tankH + 0.04, 0],
    });

    // 방열 핀 — 양쪽에 여러 장. 이 지느러미가 변압기의 실루엣을 만든다.
    mesh.material('metal');
    const fins = Math.max(4, Math.round(tankD / 0.16));
    for (const sx of [1, -1]) {
      for (let i = 0; i < fins; i++) {
        const z = -tankD / 2 + 0.08 + (i * (tankD - 0.16)) / (fins - 1);
        mesh.box(finD, tankH * 0.66, 0.035, {
          at: [sx * (tankW / 2 + finD / 2), padH + tankH * 0.5, z],
        });
      }
      // 핀을 잇는 상하 헤더 파이프.
      for (const y of [padH + tankH * 0.2, padH + tankH * 0.8]) {
        mesh.cylinder(0.045, 0.045, tankD, {
          at: [sx * (tankW / 2 + finD * 0.8), y, 0],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
    }

    // 고압 부싱 — 상부 커버 위에 늘어선 애자. 상부 이격 거리를 정하는 부분이다.
    const bushingH = size * 0.42;
    for (let i = 0; i < bushings; i++) {
      const x = (-tankW * 0.34 + (i * tankW * 0.68) / Math.max(1, bushings - 1)) * 1;
      mesh.material('glass');
      // 갓 여러 겹 — 애자의 특징이라 이것이 없으면 단순한 막대다.
      const skirts = 4;
      for (let k = 0; k < skirts; k++) {
        const y = padH + tankH + 0.1 + (k * bushingH) / skirts;
        mesh.cylinder(size * 0.05, size * 0.075, bushingH / skirts / 1.6, {
          at: [x, y, tankD * 0.18],
          segments: 12,
        });
      }
      mesh.material('metal');
      mesh.cylinder(size * 0.022, size * 0.022, bushingH * 0.28, {
        at: [x, padH + tankH + bushingH + 0.14, tankD * 0.18],
        segments: 8,
      });
    }

    // 저압 부싱(뒤쪽) · 방열기 팬 · 명판.
    mesh.material('metal');
    for (let i = 0; i < 3; i++) {
      const x = -tankW * 0.24 + i * tankW * 0.24;
      mesh.cylinder(size * 0.035, size * 0.045, size * 0.16, {
        at: [x, padH + tankH + 0.1, -tankD * 0.28],
        segments: 10,
      });
    }
    mesh.material('warning');
    mesh.box(size * 0.24, size * 0.16, 0.02, {
      at: [tankW * 0.22, padH + tankH * 0.72, tankD / 2 + 0.01],
    });

    return mesh.finish();
  },
};

export default transformer;
