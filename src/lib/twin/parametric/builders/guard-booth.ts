import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 경비 부스. 콘크리트 단 위에 짙은 기둥 · 밝은 허리벽 · 세 면 유리창이 서고, 처마가 깊은 지붕에 경광등과
 * 처마 밑 조명, 옆벽에 에어컨 실외기가 붙는다.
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
    const wallT = 0.08;
    const post = Math.min(0.09, size * 0.045);
    const roofY = plinth + wallH;

    // 기초 단 — 부스는 바닥에 얹히는 물건이라 낮은 콘크리트 단 위에 선다.
    mesh.material('concrete');
    mesh.bevelBox(w + 0.16, plinth, d + 0.16, {at: [0, plinth / 2, 0], bevel: 0.02});

    // 허리벽 — 창 아래 판. 벽 판은 모서리 기둥 안쪽으로 들여, 기둥과 같은 면을 나누지 않는다.
    const sill = sillY - plinth;
    const lintelY = sillY + glassH;
    const lintel = roofY - lintelY;
    mesh.material('housing');
    for (const sz of [1, -1]) {
      mesh.box(w - post, sill, wallT, {
        at: [0, plinth + sill / 2, sz * (hz - wallT / 2)],
      });
      mesh.box(w - post, lintel, wallT, {
        at: [0, lintelY + lintel / 2, sz * (hz - wallT / 2)],
      });
    }
    mesh.box(wallT, sill, d - post, {at: [hx - wallT / 2, plinth + sill / 2, 0]});
    mesh.box(wallT, lintel, d - post, {at: [hx - wallT / 2, lintelY + lintel / 2, 0]});
    // 뒷면(−X)은 통벽 — 여기에 문이 붙는다.
    mesh.box(wallT, wallH, d - post, {at: [-hx + wallT / 2, plinth + wallH / 2, 0]});
    // 허리벽 위 브랜드색 띠 — 창대 바로 아래를 두른다.
    mesh.material('accent');
    for (const sz of [1, -1]) {
      mesh.box(w - post, 0.08, 0.01, {at: [0, sillY - 0.1, sz * (hz + 0.004)]});
    }
    mesh.box(0.01, 0.08, d - post, {at: [hx + 0.004, sillY - 0.1, 0]});

    // 모서리 기둥 — 짙은 알루미늄 각관.
    mesh.material('steel');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(post, wallH, post, {
          at: [sx * (hx - post / 2), plinth + wallH / 2, sz * (hz - post / 2)],
        });
      }
    }

    // 문 — 뒷면. 문틀 · 위쪽에 유리를 낸 문짝 · 손잡이.
    const doorW = Math.min(0.85, d * 0.5);
    const doorH = Math.min(2.05, wallH * 0.78);
    const doorX = -hx - 0.01;
    mesh.material('steel');
    mesh.box(0.04, doorH + 0.05, doorW + 0.1, {
      at: [doorX, plinth + (doorH + 0.05) / 2, 0],
    });
    mesh.material('metal');
    mesh.box(0.04, doorH, doorW, {at: [doorX - 0.01, plinth + doorH / 2, 0]});
    mesh.material('glass');
    mesh.box(0.02, doorH * 0.32, doorW * 0.6, {
      at: [doorX - 0.03, plinth + doorH * 0.72, 0],
    });
    mesh.material('chrome');
    mesh.box(0.04, 0.03, 0.14, {
      at: [doorX - 0.05, plinth + Math.min(1.0, doorH * 0.5), doorW * 0.32],
    });

    // 유리 — 세 면. 차로 쪽(+X)이 제일 넓다. 창틀이 유리 둘레를 물어야 판에 붙은 유리가 아니라 창이다.
    mesh.material('glass');
    mesh.box(w - post * 2, glassH, 0.03, {at: [0, sillY + glassH / 2, hz - wallT / 2]});
    mesh.box(w - post * 2, glassH, 0.03, {
      at: [0, sillY + glassH / 2, -hz + wallT / 2],
    });
    mesh.box(0.03, glassH, d - post * 2, {at: [hx - wallT / 2, sillY + glassH / 2, 0]});
    mesh.material('metal');
    for (const sz of [1, -1]) {
      const z = sz * (hz - wallT / 2);
      mesh.box(w - post, 0.04, wallT + 0.04, {at: [0, sillY, z]});
      mesh.box(w - post, 0.04, wallT + 0.02, {at: [0, lintelY, z]});
      mesh.box(0.04, glassH, wallT + 0.01, {at: [0, sillY + glassH / 2, z]});
    }
    mesh.box(wallT + 0.04, 0.04, d - post, {at: [hx - wallT / 2, sillY, 0]});
    mesh.box(wallT + 0.02, 0.04, d - post, {at: [hx - wallT / 2, lintelY, 0]});
    // 차로 쪽 창의 미서기 틀 — 경비원이 창을 밀어 열고 서류를 주고받는 자리.
    mesh.box(wallT + 0.01, glassH, 0.04, {
      at: [hx - wallT / 2, sillY + glassH / 2, d * 0.12],
    });
    mesh.box(0.24, 0.03, d * 0.5, {at: [hx + 0.12, sillY - 0.015, d * 0.12]});

    // 카운터 — 창 아래 안쪽. 사람이 서류를 주고받는 자리다.
    mesh.material('wood');
    mesh.box(w * 0.5, 0.04, d - post * 2 - 0.02, {at: [hx * 0.5, sillY - 0.05, 0]});

    // 지붕 — 처마가 벽보다 나온다. 이 그림자가 부스를 부스로 보이게 한다. 슬래브 둘레를 브랜드색 처마 띠가
    // 두르고, 윗판은 한 단 들여 물끊기를 만든다.
    mesh.material('steel');
    mesh.box(w + eave * 2, 0.09, d + eave * 2, {at: [0, roofY + 0.045, 0]});
    mesh.material('accent');
    for (const sz of [1, -1]) {
      mesh.box(w + eave * 2 + 0.01, 0.07, 0.01, {
        at: [0, roofY + 0.045, sz * (hz + eave + 0.005)],
      });
    }
    for (const sx of [1, -1]) {
      mesh.box(0.01, 0.07, d + eave * 2 + 0.01, {
        at: [sx * (hx + eave + 0.005), roofY + 0.045, 0],
      });
    }
    mesh.material('metal');
    mesh.box(w + eave * 1.6, 0.05, d + eave * 1.6, {at: [0, roofY + 0.115, 0]});

    // 처마 밑 조명 — 차로 쪽 처마 아래에 켜진 등. 야간에 정문이 밝다는 표시다.
    mesh.material('lamp');
    mesh.box(0.06, 0.02, d * 0.5, {at: [hx + eave * 0.6, roofY - 0.01, 0]});

    // 지붕 위 경광등 — 받침 위 호박색 돔.
    const beaconY = roofY + 0.14;
    mesh.material('steel');
    mesh.cylinder(0.07, 0.08, 0.04, {
      at: [hx * 0.4, beaconY + 0.02, -hz * 0.4],
      segments: 12,
    });
    mesh.material('warning');
    mesh.lathe(
      [
        [0.06, 0],
        [0.06, 0.06],
        [0.045, 0.1],
        [0, 0.115],
      ],
      {at: [hx * 0.4, beaconY + 0.04, -hz * 0.4], segments: 12}
    );

    // 에어컨 실외기 — 옆벽(−Z) 처마 밑에 브래킷으로 건다. 처마 안쪽에 들어와 발자국을 키우지 않는다.
    const acD = Math.min(0.24, eave * 0.75);
    const acW = Math.min(0.7, w * 0.36);
    const acH = Math.min(0.5, wallH * 0.18);
    // 허리벽 높이에 단다. 창 앞을 막으면 경비원이 그쪽을 못 본다.
    const acY = plinth + Math.max(acH / 2 + 0.05, (sillY - plinth) * 0.5);
    const acZ = -hz - acD / 2;
    mesh.material('housing');
    mesh.bevelBox(acW, acH, acD, {at: [-hx * 0.35, acY, acZ], bevel: 0.012});
    mesh.material('steel');
    mesh.cylinder(acH * 0.34, acH * 0.34, 0.01, {
      at: [-hx * 0.35 - acW * 0.12, acY, acZ - acD / 2 - 0.004],
      rotation: {x: Math.PI / 2},
      segments: 16,
    });
    for (const sx of [-1, 1]) {
      mesh.box(0.04, 0.04, acD + 0.02, {
        at: [-hx * 0.35 + sx * acW * 0.35, acY - acH / 2 - 0.02, acZ + 0.01],
      });
    }

    return mesh.finish();
  },
};

export default guardBooth;
