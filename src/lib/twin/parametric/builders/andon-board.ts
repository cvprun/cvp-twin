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
    const panelTop = panelY + panelH / 2;

    // 지주 두 개 — 각관 기둥, 앵커 볼트로 박힌 밑판, 밑동의 삼각 보강판. 오른쪽 기둥 뒤로 전원 배관이 내려간다.
    mesh.material('frame');
    for (const sx of [1, -1]) {
      const x = sx * (hx - postW);
      mesh.box(postW, elevation, postW, {at: [x, elevation / 2, 0]});
      for (const side of [1, -1]) {
        // 좌우로 뒤집은 쪽은 감김도 뒤집어야 앞면이 밖을 본다.
        const gusset: [number, number][] = [
          [postW / 2, 0.02],
          [postW / 2 + postW * 0.7, 0.02],
          [postW / 2, 0.02 + postW * 1.6],
        ].map(([u, v]) => [side * u, v] as [number, number]);
        mesh.extrude(side > 0 ? gusset : gusset.reverse(), 0.008, {at: [x, 0, 0]});
      }
    }
    // 지주를 잇는 가로 보 — 판 뒤에 숨는다.
    mesh.box(width - postW, postW * 0.8, postW * 0.8, {
      at: [0, elevation + panelH * 0.5, -postZ],
    });
    mesh.material('steel');
    for (const sx of [1, -1]) {
      mesh.bevelBox(postW * 2.4, 0.02, postW * 2.4, {
        at: [sx * (hx - postW), 0.01, 0],
        bevel: 0.006,
      });
    }
    mesh.material('metal');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.02, 0.014, 0.02, {
          at: [sx * (hx - postW) + sz * postW * 0.85, 0.027, -sz * postW * 0.85],
        });
      }
      // 기둥 머리와 함 밑면을 잇는 받침쇠.
      mesh.box(postW * 1.6, 0.012, 0.1, {
        at: [sx * (hx - postW), elevation - 0.006, 0],
      });
    }
    mesh.material('rubber');
    mesh.cylinder(0.014, 0.014, elevation - 0.05, {
      at: [hx - postW, 0.05 + (elevation - 0.05) / 2, -postW / 2 - 0.016],
      segments: 8,
    });

    // 함 — 앞면이 넓고 평평하다. 상태색이 여기 얹힌다. 위아래 테두리가 함을 물고 있다.
    mesh.material('accent');
    mesh.bevelBox(width, panelH, 0.1, {at: [0, panelY, 0], bevel: 0.012});
    mesh.material('frame');
    mesh.box(width + 0.06, 0.05, 0.13, {at: [0, panelTop, 0]});
    mesh.box(width + 0.06, 0.05, 0.13, {at: [0, panelY - panelH / 2, 0]});

    // 표시 구획 — 세 칸(생산/목표/이상). 검은 유리 칸마다 숫자 자리가 빛난다 — 칸이 나뉘고 숫자가 보여야
    // 전광판으로 읽힌다. 마지막 칸(이상)은 붉은 숫자다.
    const cellW = width * 0.28;
    const cellH = panelH * 0.5;
    const cellY = panelY + panelH * 0.08;
    mesh.material('screen');
    for (let i = 0; i < 3; i++) {
      mesh.box(cellW, cellH, 0.02, {at: [(i - 1) * width * 0.32, cellY, 0.06]});
    }
    const digitW = Math.min(cellW / 5, cellH * 0.45);
    for (let i = 0; i < 3; i++) {
      mesh.material(i === 2 ? 'signal' : 'led');
      for (let k = 0; k < 3; k++) {
        mesh.box(digitW * 0.8, cellH * 0.5, 0.004, {
          at: [(i - 1) * width * 0.32 + (k - 1) * digitW * 1.15, cellY, 0.071],
        });
      }
    }
    // 하단 이름표 띠 — 흰 판에 칸마다 글자 자리.
    mesh.material('paint');
    mesh.box(width * 0.94, panelH * 0.16, 0.02, {
      at: [0, panelY - panelH * 0.3, 0.06],
    });
    mesh.material('rubber');
    for (let i = 0; i < 3; i++) {
      mesh.box(cellW * 0.5, panelH * 0.05, 0.004, {
        at: [(i - 1) * width * 0.32, panelY - panelH * 0.3, 0.071],
      });
    }

    // 상부 신호등 셋(적 · 황 · 녹) — 안돈의 상징. 강철 받침 위에 둥근 머리의 렌즈가 선다. 세 개가 나란한
    // 실루엣 자체가 이 설비를 말해 준다.
    const lampBase = panelTop + 0.025;
    (['signal', 'warning', 'led'] as const).forEach((lens, i) => {
      const x = (i - 1) * 0.16;
      mesh.material('steel');
      mesh.cylinder(0.05, 0.05, 0.03, {at: [x, lampBase + 0.015, 0], segments: 12});
      mesh.material(lens);
      mesh.lathe(
        [
          [0.042, 0],
          [0.042, 0.07],
          [0.03, 0.088],
          [0, 0.095],
        ],
        {at: [x, lampBase + 0.03, 0], segments: 12}
      );
    });

    return mesh.finish();
  },
};

export default andonBoard;
