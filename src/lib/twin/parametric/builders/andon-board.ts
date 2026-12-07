import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 안돈 보드(라인 상태 전광판).
 *
 * 라인 위에 걸려 상태를 알리는 판이다. 화면에 무엇을 표시할지는 파라미터가 아니라
 * **바인딩이 정한다** — 상태색(emissive)이 패널에 얹히는 것이 이 에셋의 쓸모라,
 * 패널 면적을 크고 평평하게 잡아 색이 넓게 보이도록 한다.
 */
const andonBoard: ParametricBuilder = {
  id: 'andon-board',
  nameKey: 'andonBoard',
  category: 'sensor',
  tags: ['andon', 'display', 'status', 'lean', 'signage'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.8,
      min: 0.6,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.9,
      min: 0.4,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 2.6,
      min: 1.5,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.8);
    const panelH = num(params.height, 0.9);
    const elevation = num(params.elevation, 2.6);

    const hx = width / 2;
    const postW = Math.max(0.08, width * 0.05);
    const postZ = 0.1;
    const panelY = elevation + panelH / 2;

    const mesh = new MeshBuilder();

    // 지주 두 개와 밑판.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      const x = sx * (hx - postW);
      mesh.box(postW, elevation, postW, {at: [x, elevation / 2, 0]});
      mesh.material('metal');
      mesh.box(postW * 2.4, 0.03, postW * 2.4, {at: [x, 0.015, 0]});
      mesh.material('frame');
    }
    // 지주를 잇는 가로 보 — 판 뒤에 숨는다.
    mesh.box(width - postW, postW * 0.8, postW * 0.8, {
      at: [0, elevation + panelH * 0.5, -postZ],
    });

    // 패널 — 앞면이 넓고 평평하다. 상태색이 여기 얹힌다.
    mesh.material('accent');
    mesh.box(width, panelH, 0.1, {at: [0, panelY, 0]});
    // 테두리.
    mesh.material('frame');
    mesh.box(width + 0.06, 0.05, 0.13, {at: [0, panelY + panelH / 2, 0]});
    mesh.box(width + 0.06, 0.05, 0.13, {at: [0, panelY - panelH / 2, 0]});

    // 표시 구획 — 세 칸(생산/목표/이상). 칸이 나뉘어야 전광판으로 읽힌다.
    mesh.material('glass');
    for (let i = 0; i < 3; i++) {
      const w = width * 0.28;
      const x = -width * 0.32 + i * width * 0.32;
      mesh.box(w, panelH * 0.5, 0.02, {at: [x, panelY + panelH * 0.08, 0.06]});
    }
    // 하단 라벨 띠.
    mesh.material('frame');
    mesh.box(width * 0.94, panelH * 0.16, 0.02, {
      at: [0, panelY - panelH * 0.3, 0.06],
    });

    // 상부 경광등 세 개 — 안돈의 상징. 색은 뷰어가 칠하지만, 세 개가 나란한
    // 실루엣 자체가 이 설비를 말해 준다.
    mesh.material('warning');
    for (let i = 0; i < 3; i++) {
      mesh.cylinder(0.05, 0.05, 0.12, {
        at: [(i - 1) * 0.16, panelY + panelH / 2 + 0.09, 0],
        segments: 10,
      });
    }

    return mesh.finish();
  },
};

export default andonBoard;
