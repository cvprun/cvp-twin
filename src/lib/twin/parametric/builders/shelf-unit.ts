import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 경량 부품 선반.
 *
 * 폭은 +X, 깊이는 Z, 바닥은 y = 0 — 팔레트 랙과 같은 규약이라 같은 통로에
 * 섞어 놓아도 회전만으로 줄이 맞는다. 기둥을 각파이프가 아니라 앵글(ㄱ자)로
 * 세운 이유는, 두꺼운 기둥을 쓰면 랙과 실루엣이 겹쳐 "경량 선반"이라는
 * 정보가 사라지기 때문이다.
 */
const shelfUnit: ParametricBuilder = {
  id: 'shelf-unit',
  nameKey: 'shelfUnit',
  category: 'storage',
  tags: ['shelf', 'storage', 'parts', 'bin'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.2,
      min: 0.4,
      max: 3,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 0.5,
      min: 0.2,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2,
      min: 0.4,
      max: 3,
      step: 0.05,
      unit: 'm',
    },
    shelves: {kind: 'integer', labelKey: 'shelves', default: 4, min: 2, max: 8},
    backPanel: {kind: 'boolean', labelKey: 'backPanel', default: false},
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.2);
    const depth = num(params.depth, 0.5);
    const height = num(params.height, 2);
    // 단 수는 ParamDef 상한으로 한 번 더 조인다. 문서에서 올라온 값이 상한을
    // 넘으면 판재·클립이 그대로 정점 폭발이 된다.
    const shelves = Math.min(8, Math.max(2, int(params.shelves, 4)));
    const backPanel = bool(params.backPanel, false);

    const mesh = new MeshBuilder();
    const corners = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const;
    const flange = 0.04;
    const web = 0.008;
    const topY = height - 0.03;
    const baseY = Math.min(0.12, height * 0.12);
    const step = (topY - baseY) / (shelves - 1);
    const boardW = width - 0.02;
    const boardD = depth - 0.02;

    // 앵글 기둥. 날개 둘을 얇은 상자로 세우면 슬롯 앵글 특유의 ㄱ자 단면이
    // 나오고, 모서리마다 두 면 중 하나만 보여 골조가 가벼워 보인다.
    mesh.material('frame');
    for (const [sx, sz] of corners) {
      const ox = (sx * width) / 2;
      const oz = (sz * depth) / 2;
      mesh.box(flange, height, web, {
        at: [ox - (sx * flange) / 2, height / 2, oz - (sz * web) / 2],
      });
      mesh.box(web, height, flange, {
        at: [ox - (sx * web) / 2, height / 2, oz - (sz * flange) / 2],
      });
    }

    for (let i = 0; i < shelves; i++) {
      const y = baseY + step * i;
      mesh.material('metal');
      mesh.box(boardW, 0.016, boardD, {at: [0, y, 0]});
      // 앞뒤 절곡 립. 판재 한 장만 놓으면 옆에서 볼 때 두께가 0 처럼 읽혀
      // 선반이 종이 모형이 된다.
      for (const sz of [1, -1]) {
        mesh.box(boardW, 0.03, 0.01, {at: [0, y - 0.007, (sz * (boardD - 0.01)) / 2]});
      }
      // 기둥에 판을 물리는 클립. 단 높이를 바꿔 끼우는 선반이라는 표시다.
      mesh.material('accent');
      for (const [sx, sz] of corners) {
        mesh.box(0.05, 0.028, 0.05, {
          at: [sx * (width / 2 - 0.045), y - 0.022, sz * (depth / 2 - 0.045)],
        });
      }
    }

    mesh.material('metal');
    if (backPanel) {
      // 뒤판은 최상단 판재보다 위로 올라가지 않게 잡는다. 기둥 밖으로 삐져나온
      // 얇은 판은 멀리서 보면 잘못 배치된 벽처럼 읽힌다.
      const panelTop = topY + 0.01;
      const panelBottom = Math.max(0.02, baseY - 0.1);
      mesh.box(boardW, panelTop - panelBottom, 0.006, {
        at: [0, (panelTop + panelBottom) / 2, -(depth / 2 - 0.012)],
      });
    } else {
      // 뒤판이 없으면 실물은 X 브레이스로 비틀림을 잡는다. 이걸 빼면 기둥 넷이
      // 서로 붙어 있지 않은 것처럼 보인다.
      const span = width - 0.08;
      const rise = height - 0.1;
      const angle = Math.atan2(rise, span);
      for (const sign of [1, -1]) {
        mesh.box(Math.hypot(span, rise), 0.022, 0.008, {
          at: [0, height / 2, -(depth / 2 - 0.012)],
          rotation: {z: sign * angle},
        });
      }
    }

    // 조절 발. 얇은 패드라 y = 0 아래로는 내려가지 않는다.
    mesh.material('rubber');
    for (const [sx, sz] of corners) {
      mesh.box(0.06, 0.012, 0.06, {
        at: [sx * (width / 2 - 0.025), 0.006, sz * (depth / 2 - 0.025)],
      });
    }

    return mesh.finish();
  },
};

export default shelfUnit;
