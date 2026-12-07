import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 점검 통로 브리지(캣워크).
 *
 * 컨베이어·배관 위를 가로지르는 다리다. mezzanine(넓은 데크)과 달리 **건너가는
 * 것**이 목적이라 좁고 길며, 양 끝 지지 기둥 사이가 비어 있어야 그 아래로
 * 설비가 지나간다 — 그 통과 높이가 이 에셋의 존재 이유다.
 */
const catwalkBridge: ParametricBuilder = {
  id: 'catwalk-bridge',
  nameKey: 'catwalkBridge',
  category: 'infrastructure',
  tags: ['catwalk', 'bridge', 'walkway', 'platform', 'access'],
  params: {
    span: {
      kind: 'number',
      labelKey: 'span',
      default: 6,
      min: 2,
      max: 16,
      step: 0.5,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 3,
      min: 1.5,
      max: 8,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.9,
      min: 0.6,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const span = num(params.span, 6);
    const elevation = num(params.elevation, 3);
    const width = num(params.width, 0.9);

    const hx = span / 2;
    const hz = width / 2;
    const deckT = 0.06;
    const stringerH = Math.max(0.18, span * 0.035);
    const railH = 1.1;
    const legW = 0.1;

    const mesh = new MeshBuilder();

    // 양 끝 지지 기둥 — 네 개. 그 사이는 비어 있어야 설비가 지나간다.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(legW, elevation - stringerH, legW, {
          at: [sx * (hx - legW / 2), (elevation - stringerH) / 2, sz * (hz - legW / 2)],
        });
      }
      // 기둥 밑판과 가새.
      mesh.material('metal');
      for (const sz of [1, -1]) {
        mesh.box(legW * 2, 0.02, legW * 2, {
          at: [sx * (hx - legW / 2), 0.01, sz * (hz - legW / 2)],
        });
      }
      mesh.box(legW * 0.7, 0.06, width - legW, {
        at: [sx * (hx - legW / 2), elevation * 0.4, 0],
      });
      mesh.material('frame');
    }

    // 스트링어(주형) 두 줄과 그 사이의 발판 그레이팅.
    mesh.material('frame');
    for (const sz of [1, -1]) {
      mesh.box(span, stringerH, 0.06, {
        at: [0, elevation - stringerH / 2, sz * hz],
      });
    }
    mesh.material('metal');
    mesh.box(span, deckT, width - 0.06, {
      at: [0, elevation - deckT / 2, 0],
    });
    // 그레이팅 무늬 — 발판이 판이 아니라 격자라는 표시.
    const bars = Math.max(6, Math.round(span / 0.35));
    for (let i = 0; i < bars; i++) {
      const x = -hx + (span * (i + 0.5)) / bars;
      mesh.box(0.04, deckT + 0.012, width - 0.1, {
        at: [x, elevation - deckT / 2, 0],
      });
    }

    // 난간 — 상부 레일 · 중간 레일 · 발끝막이(토보드). 셋이 안전 규격의 최소다.
    mesh.material('frame');
    for (const sz of [1, -1]) {
      const z = sz * hz;
      mesh.box(span, 0.05, 0.05, {at: [0, elevation + railH, z]});
      mesh.box(span, 0.04, 0.04, {at: [0, elevation + railH * 0.5, z]});
      mesh.material('warning');
      mesh.box(span, 0.12, 0.03, {at: [0, elevation + 0.06, z]});
      mesh.material('frame');
      const posts = Math.max(2, Math.round(span / 1.5) + 1);
      for (let i = 0; i < posts; i++) {
        const x = -hx + 0.06 + (i * (span - 0.12)) / (posts - 1);
        mesh.box(0.05, railH, 0.05, {at: [x, elevation + railH / 2, z]});
      }
    }

    return mesh.finish();
  },
};

export default catwalkBridge;
