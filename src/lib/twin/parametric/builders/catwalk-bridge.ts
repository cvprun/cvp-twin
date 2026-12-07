import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 점검 통로 브리지(캣워크).
 *
 * 컨베이어·배관 위를 가로지르는 다리다. mezzanine(넓은 데크)과 달리 **건너가는
 * 것**이 목적이라 좁고 길며, 양 끝 지지 기둥 사이가 비어 있어야 그 아래로
 * 설비가 지나간다 — 그 통과 높이가 이 에셋의 존재 이유다. 그래서 가새도 양 끝 기둥
 * 틀 안에만 두고, 스팬 아래로는 데크를 받치는 가로보 말고 아무것도 내리지 않는다.
 *
 * 주형은 바깥으로 열린 채널, 발판은 어두운 그레이팅 판 위에 밝은 지지봉, 난간은 노란 강관(손스침 · 중간대 ·
 * 기둥)과 발끝막이다.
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
    const deckT = 0.05;
    const stringerH = Math.max(0.18, span * 0.035);
    const railH = 1.1;
    const legW = 0.1;
    const tube = 0.022;

    const mesh = new MeshBuilder();

    // 양 끝 지지 틀 — 기둥 둘 · 가로 연결재 · X 가새. 가새를 틀 평면(YZ)에 두어 스팬 아래를 비운다.
    const legTop = elevation - stringerH;
    for (const sx of [1, -1]) {
      const x = sx * (hx - legW / 2);
      mesh.material('frame');
      for (const sz of [1, -1]) {
        mesh.bevelBox(legW, legTop, legW, {
          at: [x, legTop / 2, sz * (hz - legW / 2)],
          bevel: 0.008,
        });
      }
      mesh.material('steel');
      const inner = hz - legW;
      const [lo, hi] = [Math.min(0.35, legTop * 0.2), legTop - 0.15];
      mesh.box(legW * 0.6, 0.06, inner * 2, {at: [x, lo, 0]});
      if (hi - lo > 0.6) {
        mesh.beam([x, lo + 0.03, inner], [x, hi, -inner], 0.04, {depth: 0.01});
        mesh.beam([x, lo + 0.03, -inner], [x, hi, inner], 0.04, {depth: 0.01});
      }
      // 기둥 머리의 캡 — 주형이 얹히는 자리.
      mesh.box(legW * 1.3, 0.016, width + 0.02, {at: [x, legTop - 0.008, 0]});
      // 밑판과 앵커 볼트.
      for (const sz of [1, -1]) {
        const z = sz * (hz - legW / 2);
        mesh.box(legW * 2, 0.02, legW * 2, {at: [x, 0.01, z], material: 'steel'});
        for (const dx of [-1, 1]) {
          mesh.cylinder(0.012, 0.012, 0.022, {
            at: [x + dx * legW * 0.72, 0.031, z],
            segments: 6,
            material: 'metal',
          });
        }
      }
    }

    // 주형 — 바깥으로 열린 채널(웨브 + 위아래 플랜지). 판 한 장이면 다리가 아니라 판자로 읽힌다.
    mesh.material('frame');
    const flangeW = 0.07;
    const flangeT = 0.012;
    for (const sz of [1, -1]) {
      const z = sz * hz;
      mesh.box(span, stringerH, 0.012, {at: [0, elevation - stringerH / 2, z]});
      for (const y of [elevation - flangeT / 2, elevation - stringerH + flangeT / 2]) {
        mesh.box(span, flangeT, flangeW, {
          at: [0, y, z + sz * (flangeW / 2 - 0.006)],
        });
      }
    }
    // 가로보 — 두 주형을 잇고 발판을 받친다. 아래에서 올려다볼 때 다리의 리듬이 된다.
    const crossCount = Math.max(2, Math.round(span / 1.2) + 1);
    mesh.material('steel');
    for (let i = 0; i < crossCount; i++) {
      const x = -hx + 0.08 + ((span - 0.16) * i) / (crossCount - 1);
      mesh.box(0.05, 0.08, width - 0.012, {at: [x, elevation - deckT - 0.04, 0]});
    }

    // 발판 — 어두운 그레이팅 판 위에 밝은 지지봉. 봉 하나하나를 다 그리면 스팬 16 m 에서 상자가 수백 개다.
    const deckW = width - 0.014;
    mesh.material('steel');
    mesh.box(span - 0.01, deckT * 0.7, deckW, {
      at: [0, elevation - deckT * 0.35 - 0.004, 0],
    });
    mesh.material('metal');
    const bars = Math.max(6, Math.round(span / 0.3));
    for (let i = 0; i < bars; i++) {
      const x = -hx + (span * (i + 0.5)) / bars;
      mesh.box(0.025, deckT * 0.5, deckW, {at: [x, elevation - deckT * 0.25, 0]});
    }
    for (const sz of [1, -1]) {
      mesh.box(span - 0.01, deckT * 0.5, 0.02, {
        at: [0, elevation - deckT * 0.25, sz * (deckW / 2 - 0.05)],
      });
    }

    // 난간 — 손스침 · 중간대 · 발끝막이 · 기둥. 넷이 안전 규격의 최소다.
    const posts = Math.max(2, Math.round(span / 1.5) + 1);
    for (const sz of [1, -1]) {
      const z = sz * (hz - 0.02);
      // 발끝막이 — 공구가 아래로 떨어지지 않게 데크 가장자리를 막는 판.
      mesh.box(span, 0.12, 0.008, {
        at: [0, elevation + 0.06, sz * (hz - 0.002)],
        material: 'frame',
      });
      mesh.material('warning');
      for (let i = 0; i < posts; i++) {
        const x = -hx + 0.06 + (i * (span - 0.12)) / (posts - 1);
        mesh.cylinder(tube * 0.9, tube * 0.9, railH - tube, {
          at: [x, elevation + (railH - tube) / 2, z],
          segments: 8,
        });
        // 기둥 밑동 브래킷 — 주형 플랜지에 볼트로 물린다.
        mesh.box(0.08, 0.06, 0.012, {
          at: [x, elevation + 0.03, sz * (hz - 0.02 - tube - 0.006)],
          material: 'steel',
        });
      }
      for (const [y, r] of [
        [elevation + railH - tube, tube],
        [elevation + railH * 0.5, tube * 0.75],
      ] as const) {
        mesh.cylinder(r, r, span - 0.04, {
          at: [0, y, z],
          rotation: {z: Math.PI / 2},
          segments: 8,
        });
      }
    }

    return mesh.finish();
  },
};

export default catwalkBridge;
