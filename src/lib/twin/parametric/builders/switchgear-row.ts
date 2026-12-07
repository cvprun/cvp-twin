import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 배전반 열(큐비클 스위치기어).
 *
 * machine-cabinet 과 달리 **열(row) 단위**가 기본이다 — 배전반은 한 면만
 * 놓이는 일이 거의 없고, 전기실 배치에서 세는 단위도 "몇 면"이다. 면마다
 * 문·계기창·명판이 반복되고 상부를 케이블 덕트가 관통한다.
 */
const switchgearRow: ParametricBuilder = {
  id: 'switchgear-row',
  nameKey: 'switchgearRow',
  category: 'machine',
  tags: ['switchgear', 'electrical', 'panel', 'mcc', 'plant-room'],
  params: {
    panels: {kind: 'integer', labelKey: 'panels', default: 4, min: 1, max: 12},
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.2,
      min: 1.6,
      max: 2.6,
      step: 0.05,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 0.8,
      min: 0.4,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const panels = Math.min(12, int(params.panels, 4));
    const height = num(params.height, 2.2);
    const depth = num(params.depth, 0.8);

    // 면 폭은 규격이 대체로 정해져 있어 파라미터로 열지 않는다.
    const panelW = 0.8;
    const totalX = panels * panelW;
    const hx = totalX / 2;
    const hz = depth / 2;
    const plinth = 0.1;
    const bodyH = height - plinth;

    const mesh = new MeshBuilder();

    // 기초 채널 — 전기실 바닥에 먼저 깔리는 형강이다.
    mesh.material('frame');
    mesh.box(totalX, plinth, depth * 0.96, {at: [0, plinth / 2, 0]});

    for (let i = 0; i < panels; i++) {
      const cx = -hx + panelW * (i + 0.5);

      // 큐비클 본체.
      mesh.material('accent');
      mesh.box(panelW - 0.01, bodyH, depth, {at: [cx, plinth + bodyH / 2, 0]});

      // 앞면 도어 — 손잡이와 경첩 선으로 면 경계가 드러난다.
      mesh.material('metal');
      mesh.box(panelW * 0.92, bodyH * 0.6, 0.03, {
        at: [cx, plinth + bodyH * 0.42, hz + 0.015],
      });
      mesh.box(0.05, bodyH * 0.16, 0.05, {
        at: [cx + panelW * 0.36, plinth + bodyH * 0.42, hz + 0.04],
      });

      // 계기창과 표시등 — 면마다 하나씩. 배전반을 알아보는 단서다.
      mesh.material('glass');
      mesh.box(panelW * 0.5, bodyH * 0.14, 0.02, {
        at: [cx, plinth + bodyH * 0.82, hz + 0.02],
      });
      mesh.material('warning');
      for (let k = 0; k < 3; k++) {
        mesh.cylinder(0.018, 0.018, 0.03, {
          at: [cx - 0.16 + k * 0.16, plinth + bodyH * 0.68, hz + 0.015],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
      // 명판.
      mesh.material('frame');
      mesh.box(panelW * 0.44, 0.07, 0.015, {
        at: [cx, plinth + bodyH * 0.94, hz + 0.012],
      });
    }

    // 상부 케이블 덕트 — 열 전체를 관통한다. 이게 있어야 낱개 캐비닛이 아니라
    // 한 벌의 배전반으로 읽힌다.
    mesh.material('metal');
    mesh.box(totalX + 0.06, 0.18, depth * 0.5, {
      at: [0, height + 0.09, -hz * 0.4],
    });
    for (let i = 0; i <= panels; i++) {
      const x = -hx + i * panelW;
      mesh.box(0.02, bodyH * 0.98, depth, {at: [x, plinth + bodyH / 2, 0]});
    }

    return mesh.finish();
  },
};

export default switchgearRow;
