import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 용접 와이어 페일 팩(드럼 포장).
 *
 * 도면의 Pail Pack(Ø600 × H1200, 100 kg)이다. 드럼 자체는 규격품이라 지름·높이만
 * 파라미터고, 여러 통을 쓰는 현장을 위해 +X 로 나열한다.
 *
 * 원뿔 후드와 콘딧이 없으면 평범한 드럼통과 구별되지 않는다 — 와이어가 위로 뽑혀
 * 나가는 물건이라는 것이 이 둘로만 읽힌다.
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

    for (let i = 0; i < count; i++) {
      const cx = first + i * pitch;

      // 드럼 동체와 상하 롤링 후프. 후프가 없으면 매끈한 원통이라 종이통으로 보인다.
      mesh.material('metal');
      mesh.cylinder(r, r, height, {at: [cx, height / 2, 0], segments: 20});
      mesh.material('frame');
      for (const t of [0.12, 0.5, 0.88]) {
        mesh.cylinder(r + 0.012, r + 0.012, 0.035, {
          at: [cx, height * t, 0],
          segments: 20,
          caps: false,
        });
      }
      // 라벨 — 어느 면이 앞인지, 그리고 규격품임을 알리는 표시.
      mesh.material('accent');
      mesh.box(0.01, height * 0.26, diameter * 0.5, {
        at: [cx, height * 0.62, r + 0.005],
      });

      if (hood) {
        const hoodH = r * 1.1;
        mesh.material('frame');
        mesh.cylinder(r * 0.16, r, hoodH, {
          at: [cx, height + hoodH / 2, 0],
          segments: 20,
          caps: false,
        });
        mesh.material('metal');
        mesh.cylinder(r * 0.2, r * 0.2, 0.05, {
          at: [cx, height + hoodH + 0.02, 0],
          segments: 14,
        });
      }

      if (conduit) {
        // 와이어 콘딧 — 후드 꼭대기에서 뽑혀 나와 꺾인다. 짧은 마디 셋으로 굽힘을
        // 흉내 내면 원기둥 하나보다 훨씬 배관처럼 읽힌다.
        const top = height + (hood ? r * 1.1 + 0.04 : 0.03);
        mesh.material('rubber');
        mesh.cylinder(0.022, 0.022, 0.3, {
          at: [cx, top + 0.15, 0],
          segments: 8,
          caps: false,
        });
        // 굽힘 중심은 직관이 끝나는 점의 **옆**이다. 중심을 끝점에 두면 호가
        // 반지름만큼 위에서 시작해 직관과 사이가 벌어진다.
        const bend = 0.18;
        for (let k = 0; k < 3; k++) {
          const a = ((k + 0.5) / 3) * (Math.PI / 2);
          mesh.cylinder(0.022, 0.022, 0.12, {
            at: [cx + bend - Math.cos(a) * bend, top + 0.3 + Math.sin(a) * bend, 0],
            rotation: {z: -a},
            segments: 8,
            caps: false,
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default wirePailPack;
