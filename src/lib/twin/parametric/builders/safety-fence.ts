import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 기계 방호 펜스(메시 가드) 한 구간.
 *
 * 철망을 실제 격자로 짜면 칸 하나에 상자가 수백 개 들어가 정점 예산이 이 에셋
 * 하나로 끝난다. 그래서 얇은 판 한 장 위에 굵은 와이어 몇 줄만 얹는다 — 필요한
 * 것은 "여기부터 셀 안"이라는 신호이지 철망의 눈금이 아니다.
 */
const safetyFence: ParametricBuilder = {
  id: 'safety-fence',
  nameKey: 'safetyFence',
  category: 'infrastructure',
  tags: ['fence', 'safety', 'guard', 'cell'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 4,
      min: 0.5,
      max: 30,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 0.5,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    postSpacing: {
      kind: 'number',
      labelKey: 'postSpacing',
      default: 2,
      min: 0.5,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    gate: {kind: 'boolean', labelKey: 'gate', default: false},
  },
  build(params: ParamValues) {
    const length = num(params.length, 4);
    const height = num(params.height, 2);
    const spacing = num(params.postSpacing, 2);
    const gate = bool(params.gate, false);

    const mesh = new MeshBuilder();
    const post = 0.05;
    // 패널을 바닥에 붙이지 않는 이유는 청소·배선 때문이다. 실제로 다 띄워 놓는다.
    const panelBottom = 0.12;
    const panelTop = height - 0.07;

    // 길이 30 m 에 간격 0.5 m 면 칸이 60개가 되어 정점이 폭발한다. 칸 수를 먼저
    // 묶고 폭을 다시 나누면 상한을 지키면서 파라미터를 통째로 무시하지도 않는다.
    const bays = Math.min(16, Math.max(1, Math.round(length / Math.max(spacing, 0.5))));
    const bayWidth = length / bays;
    const gateBay = gate ? bays - 1 : -1;

    // 와이어를 판과 같은 평면에 두면 z-fighting 으로 지글거려서 앞뒤로 갈라 놓는다.
    const infill = (cx: number, w: number, y0: number, y1: number, z: number) => {
      const h = y1 - y0;
      if (w <= 0.05 || h <= 0.05) {
        return;
      }
      const cy = (y0 + y1) / 2;
      mesh.material('metal');
      mesh.box(w, h, 0.004, {at: [cx, cy, z]});
      const verticals = Math.min(8, Math.max(2, Math.round(w / 0.3)));
      for (let i = 1; i <= verticals; i++) {
        const x = cx - w / 2 + (w * i) / (verticals + 1);
        mesh.box(0.014, h, 0.014, {at: [x, cy, z + 0.009]});
      }
      const horizontals = Math.min(5, Math.max(2, Math.round(h / 0.45)));
      for (let i = 1; i <= horizontals; i++) {
        const y = y0 + (h * i) / (horizontals + 1);
        mesh.box(w, 0.014, 0.014, {at: [cx, y, z - 0.009]});
      }
    };

    // 기둥. 이웃한 두 칸이 한 기둥을 공유하므로 bays + 1 개다.
    for (let i = 0; i <= bays; i++) {
      const x = -length / 2 + i * bayWidth;
      mesh.material('frame');
      mesh.box(post, height, post, {at: [x, height / 2, 0]});
      mesh.material('metal');
      mesh.box(post + 0.09, 0.014, post + 0.09, {at: [x, 0.007, 0]});
      mesh.box(post + 0.02, 0.012, post + 0.02, {at: [x, height - 0.006, 0]});
      // 패널을 기둥에 무는 클램프. 이게 있어야 세워 둔 판이 아니라 조립식 가드로 읽힌다.
      for (const y of [panelBottom + 0.07, panelTop - 0.07]) {
        mesh.box(0.03, 0.07, post + 0.06, {at: [x, y, 0]});
      }
    }

    for (let bay = 0; bay < bays; bay++) {
      const cx = -length / 2 + bay * bayWidth + bayWidth / 2;
      const inner = bayWidth - post;

      if (bay !== gateBay) {
        mesh.material('frame');
        for (const y of [panelBottom + 0.025, panelTop - 0.025]) {
          mesh.box(inner, 0.05, 0.03, {at: [cx, y, 0]});
        }
        infill(cx, inner - 0.03, panelBottom + 0.05, panelTop - 0.05, 0);
        mesh.material('warning');
        mesh.box(inner, 0.09, 0.012, {at: [cx, panelBottom + 0.1, 0.014]});
        continue;
      }

      // 게이트는 문틀보다 앞으로 나온 별개의 문짝으로 그린다. 같은 평면에 두면
      // 실루엣만 보고 어느 칸이 열리는 칸인지 알 수 없다.
      const leafZ = 0.05;
      const leafW = inner - 0.04;
      const leafMid = (panelBottom + panelTop) / 2;
      const handleY = panelBottom + (panelTop - panelBottom) * 0.45;

      mesh.material('frame');
      for (const y of [panelBottom + 0.03, panelTop - 0.03]) {
        mesh.box(leafW, 0.06, 0.04, {at: [cx, y, leafZ]});
      }
      for (const dx of [-leafW / 2 + 0.03, leafW / 2 - 0.03]) {
        mesh.box(0.06, panelTop - panelBottom, 0.04, {at: [cx + dx, leafMid, leafZ]});
      }
      infill(cx, leafW - 0.09, panelBottom + 0.08, panelTop - 0.08, leafZ);

      mesh.material('metal');
      for (const y of [panelBottom + 0.18, panelTop - 0.18]) {
        mesh.cylinder(0.028, 0.028, 0.09, {
          at: [cx - bayWidth / 2 + 0.035, y, 0.03],
          segments: 12,
        });
      }

      // 손잡이와 인터록 스위치. 안전 게이트는 인터록이 붙어 있어야 "열면 셀이
      // 정지하는 문"으로 읽힌다.
      mesh.material('accent');
      mesh.box(0.035, 0.24, 0.035, {
        at: [cx + leafW / 2 - 0.03, handleY, leafZ + 0.075],
      });
      for (const y of [handleY - 0.1, handleY + 0.1]) {
        mesh.box(0.03, 0.035, 0.07, {at: [cx + leafW / 2 - 0.03, y, leafZ + 0.04]});
      }
      mesh.box(0.05, 0.13, 0.05, {
        at: [cx + bayWidth / 2, Math.min(panelTop - 0.12, handleY + 0.3), leafZ - 0.01],
      });
      mesh.material('warning');
      mesh.box(leafW, 0.1, 0.014, {at: [cx, panelTop - 0.16, leafZ + 0.028]});
    }

    return mesh.finish();
  },
};

export default safetyFence;
