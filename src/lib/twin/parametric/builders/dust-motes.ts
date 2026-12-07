import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {count, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 부유 먼지 — 빛 속에 떠다니는 알갱이.
 *
 * 공기가 비어 있으면 씬이 진공처럼 보인다. 천창에서 든 빛에 먼지가 반짝여야 그
 * 사이에 공기가 있다고 읽힌다. 공장·창고에서 실제로 늘 보이는 것이기도 하다.
 *
 * `environment` 카테고리다 — 카메라를 따라다니므로 놓을 자리가 없다. 실제 알갱이는
 * 스테이지가 `Points` 로 뿌리고, 이 빌더가 내는 메시는 에디터에서 "먼지가 켜져 있다"
 * 를 알리는 작은 기즈모다.
 */
export const DUST_MOTES_ID = 'dust-motes';

const GIZMO_R = 0.18;
/** 알갱이 자리와 반지름(`GIZMO_R` 배). 이전 기즈모(육각 기둥 셋)가 차지하던 상자 안에 든다. */
const MOTES: readonly (readonly [number, number, number, number])[] = [
  [0, 1.1, 0, 0.31],
  [1.6, 2.2, 0.78, 0.39],
  [-1.39, 2.78, -1, 0.4],
];
const GLINTS: readonly (readonly [number, number, number, number])[] = [
  [0.45, 2.55, -0.28, 0.17],
  [-0.33, 1.67, 0.66, 0.14],
];

const dustMotes: ParametricBuilder = {
  id: DUST_MOTES_ID,
  nameKey: 'dustMotes',
  category: 'environment',
  tags: ['dust', 'particles', 'atmosphere', 'air', 'motes'],
  params: {
    count: {
      kind: 'integer',
      labelKey: 'count',
      // 800 은 Quest 2 에서 72 fps 를 지키는 값이다. 상한은 데스크톱용이다.
      default: 800,
      min: 100,
      max: 3000,
    },
    radius: {
      kind: 'number',
      labelKey: 'radius',
      default: 25,
      min: 5,
      max: 60,
      step: 1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 8,
      min: 1,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 0.04,
      min: 0.01,
      max: 0.2,
      step: 0.01,
    },
    speed: {
      kind: 'number',
      labelKey: 'speed',
      // 먼지는 거의 멈춰 있다. 빠르면 눈이 따라가 배경이 아니라 물체가 된다.
      default: 0.12,
      min: 0.01,
      max: 1,
      step: 0.01,
    },
  },

  build(params: ParamValues) {
    // 기즈모 — 크기가 다른 알갱이 몇 개가 떠 있는 모양. 반투명 알갱이 셋 사이에 빛을 받아 반짝이는 작은
    // 알갱이 둘을 섞어 "빛 속의 먼지" 로 읽히게 한다. 실제 먼지는 스테이지가 뿌린다.
    const b = new MeshBuilder().material('glass');
    for (const [x, y, z, r] of MOTES) {
      b.sphere(r * GIZMO_R, {
        at: [x * GIZMO_R, y * GIZMO_R, z * GIZMO_R],
        segments: 8,
        rings: 4,
      });
    }
    b.material('lamp');
    for (const [x, y, z, r] of GLINTS) {
      b.sphere(r * GIZMO_R, {
        at: [x * GIZMO_R, y * GIZMO_R, z * GIZMO_R],
        segments: 6,
        rings: 4,
      });
    }

    return b
      .environment({
        gizmo: true,
        particles: {
          count: count(params.count, 800),
          radius: num(params.radius, 25),
          height: num(params.height, 8),
          size: num(params.size, 0.04),
          speed: num(params.speed, 0.12),
        },
      })
      .finish();
  },
};

export default dustMotes;
