import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 경사 컨베이어(층간 이송).
 *
 * 길이 +X · 폭 Z · 바닥 y = 0 규약을 따르되, 짐이 흘러 올라가는 방향이 +X 다.
 * 양 끝에 짧은 수평 구간을 두는 이유는 실물이 그렇기 때문이다 — 경사면이 바닥에
 * 바로 꽂히면 짐을 실을 자리가 없고, 위쪽도 마찬가지로 받아 넘길 자리가 필요하다.
 */
const conveyorIncline: ParametricBuilder = {
  id: 'conveyor-incline',
  nameKey: 'conveyorIncline',
  category: 'conveyor',
  tags: ['conveyor', 'incline', 'belt', 'elevator', 'transport'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 6,
      min: 2,
      max: 20,
      step: 0.5,
      unit: 'm',
    },
    rise: {
      kind: 'number',
      labelKey: 'rise',
      default: 2,
      min: 0.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.2,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 6);
    const rise = num(params.rise, 2);
    const width = num(params.width, 0.6);

    const hx = length / 2;
    const lowY = 0.75;
    const highY = lowY + rise;
    // 수평 구간은 전장의 1/5 씩, 짧은 컨베이어에서도 최소 0.4 m 는 남긴다.
    const flat = Math.max(0.4, Math.min(length * 0.2, 1.5));
    const runX = length - flat * 2;
    const angle = Math.atan2(rise, runX);
    const slopeLen = Math.hypot(runX, rise);

    const beltT = 0.06;
    const frameT = 0.1;
    const legW = 0.08;

    const mesh = new MeshBuilder();

    // 벨트 — 아래 수평 · 경사 · 위 수평 세 토막. 경사 토막은 중점에 각도를 준다.
    mesh.material('belt');
    mesh.box(flat, beltT, width, {at: [-hx + flat / 2, lowY, 0]});
    mesh.box(slopeLen, beltT, width, {
      at: [0, (lowY + highY) / 2, 0],
      rotation: {z: angle},
    });
    mesh.box(flat, beltT, width, {at: [hx - flat / 2, highY, 0]});

    // 프레임 — 벨트 양옆을 따라 같은 세 토막.
    mesh.material('frame');
    for (const z of [width / 2 + frameT / 2, -(width / 2 + frameT / 2)]) {
      mesh.box(flat, 0.16, frameT, {at: [-hx + flat / 2, lowY - 0.02, z]});
      mesh.box(slopeLen, 0.16, frameT, {
        at: [0, (lowY + highY) / 2 - 0.02, z],
        rotation: {z: angle},
      });
      mesh.box(flat, 0.16, frameT, {at: [hx - flat / 2, highY - 0.02, z]});
    }

    // 다리 — 경사 구간 아래는 길이가 제각각이라 x 를 따라 높이를 계산한다.
    const legs = Math.max(2, Math.round(length / 2.2) + 1);
    mesh.material('metal');
    for (let i = 0; i < legs; i++) {
      const x = -hx + 0.25 + (i * (length - 0.5)) / (legs - 1);
      const t = (x - (-hx + flat)) / runX;
      const deckY = t <= 0 ? lowY : t >= 1 ? highY : lowY + rise * t;
      const legH = deckY - 0.1;
      for (const z of [width / 2, -width / 2]) {
        mesh.box(legW, legH, legW, {at: [x, legH / 2, z]});
      }
      mesh.box(legW, legW, width, {at: [x, legH * 0.35, 0]});
    }

    // 구동 드럼(위)과 텐션 드럼(아래).
    mesh.material('metal');
    mesh.cylinder(0.09, 0.09, width + 0.06, {
      at: [hx - 0.06, highY, 0],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });
    mesh.cylinder(0.08, 0.08, width + 0.06, {
      at: [-hx + 0.06, lowY, 0],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });

    // 경사면의 미끄럼 방지 크리트. 이 가로 돌기가 있어야 짐이 굴러 내리지
    // 않는 경사 컨베이어로 읽힌다.
    mesh.material('rubber');
    const cleats = Math.max(3, Math.round(slopeLen / 0.5));
    for (let i = 0; i < cleats; i++) {
      const t = (i + 0.5) / cleats;
      const x = -hx + flat + runX * t;
      mesh.box(0.06, 0.07, width * 0.94, {
        at: [x, lowY + rise * t + beltT / 2 + 0.03, 0],
        rotation: {z: angle},
      });
    }

    return mesh.finish();
  },
};

export default conveyorIncline;
