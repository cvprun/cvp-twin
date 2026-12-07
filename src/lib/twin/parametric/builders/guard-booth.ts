import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 경비 부스.
 *
 * 정문에 서는 작은 초소다. barrier-gate 와 짝을 이루므로 차로를 향하는 면(+X)에
 * 큰 창을 두고, 그 창이 차량 눈높이에 오도록 잡는다 — 부스가 아무리 작아도
 * 그 창 하나가 "사람이 여기서 차를 본다"는 사실을 말해 준다.
 */
const guardBooth: ParametricBuilder = {
  id: 'guard-booth',
  nameKey: 'guardBooth',
  category: 'infrastructure',
  tags: ['booth', 'guard', 'security', 'gate', 'kiosk'],
  params: {
    size: {
      kind: 'number',
      labelKey: 'size',
      default: 2,
      min: 1.2,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const size = num(params.size, 2);

    const w = size;
    const d = size * 0.85;
    const wallH = size * 1.35;
    const plinth = 0.12;
    const eave = size * 0.16;

    const hx = w / 2;
    const hz = d / 2;
    const sillY = plinth + wallH * 0.42;
    const glassH = wallH * 0.42;

    const mesh = new MeshBuilder();

    // 기초 단 — 부스는 바닥에 얹히는 물건이라 낮은 단 위에 선다.
    mesh.material('frame');
    mesh.box(w + 0.16, plinth, d + 0.16, {at: [0, plinth / 2, 0]});

    // 벽 — 창 아래(허리벽)와 창 위(인방)만 남기고 앞·옆을 튼다.
    mesh.material('accent');
    const sill = sillY - plinth;
    const lintel = wallH - sill - glassH;
    for (const sz of [1, -1]) {
      mesh.box(w, sill, 0.08, {at: [0, plinth + sill / 2, sz * hz]});
      mesh.box(w, lintel, 0.08, {
        at: [0, plinth + sill + glassH + lintel / 2, sz * hz],
      });
    }
    for (const sx of [1, -1]) {
      mesh.box(0.08, sill, d, {at: [sx * hx, plinth + sill / 2, 0]});
      mesh.box(0.08, lintel, d, {
        at: [sx * hx, plinth + sill + glassH + lintel / 2, 0],
      });
    }
    // 뒷면(−X)은 통벽 — 여기에 문이 붙는다.
    mesh.box(0.08, wallH, d, {at: [-hx, plinth + wallH / 2, 0]});
    mesh.material('metal');
    mesh.box(0.05, wallH * 0.72, d * 0.42, {
      at: [-hx - 0.03, plinth + wallH * 0.36, 0],
    });

    // 유리 — 세 면. 차로 쪽(+X)이 제일 넓다.
    mesh.material('glass');
    mesh.box(w * 0.94, glassH, 0.03, {at: [0, sillY + glassH / 2, hz]});
    mesh.box(w * 0.94, glassH, 0.03, {at: [0, sillY + glassH / 2, -hz]});
    mesh.box(0.03, glassH, d * 0.94, {at: [hx, sillY + glassH / 2, 0]});
    // 창틀 세로 멀리언.
    mesh.material('frame');
    for (const sz of [1, -1]) {
      mesh.box(0.05, glassH, 0.05, {at: [0, sillY + glassH / 2, sz * hz]});
    }

    // 카운터 — 창 아래 안쪽. 사람이 서류를 주고받는 자리다.
    mesh.material('frame');
    mesh.box(w * 0.5, 0.05, d * 0.9, {at: [hx * 0.5, sillY - 0.03, 0]});

    // 지붕 — 처마가 벽보다 나온다. 이 그림자가 부스를 부스로 보이게 한다.
    mesh.material('frame');
    mesh.box(w + eave * 2, 0.09, d + eave * 2, {
      at: [0, plinth + wallH + 0.045, 0],
    });
    mesh.material('metal');
    mesh.box(w + eave * 1.6, 0.05, d + eave * 1.6, {
      at: [0, plinth + wallH + 0.11, 0],
    });

    // 지붕 위 조명 — 야간에 정문이 밝다는 표시.
    mesh.material('warning');
    mesh.box(w * 0.3, 0.07, 0.12, {
      at: [hx * 0.5, plinth + wallH + 0.17, hz * 0.9],
    });

    return mesh.finish();
  },
};

export default guardBooth;
