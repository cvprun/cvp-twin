import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 산업용 오븐 / 경화로.
 *
 * 두꺼운 단열 벽과 여닫이문, 그리고 지붕으로 빠지는 배기 덕트가 이 기계를
 * 알아보는 단서다. 문이 **바깥으로 열리는** 것이 실물이라, 열린 문짝이 앞
 * 통로를 차지한다 — 그 폭이 배치 검토에서 실제로 문제가 되는 값이다.
 */
const industrialOven: ParametricBuilder = {
  id: 'industrial-oven',
  nameKey: 'industrialOven',
  category: 'machine',
  tags: ['oven', 'furnace', 'curing', 'heat', 'batch'],
  anim: [{name: 'door', kind: 'lift'}],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 2,
      min: 1,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    depth: {
      kind: 'number',
      labelKey: 'depth',
      default: 1.8,
      min: 0.8,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.2,
      min: 1.2,
      max: 3.5,
      step: 0.1,
      unit: 'm',
    },
    door: {
      kind: 'number',
      labelKey: 'door',
      default: 0,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 2);
    const depth = num(params.depth, 1.8);
    const height = num(params.height, 2.2);
    const door = Math.min(1, Math.max(0, num(params.door, 0)));

    const hx = width / 2;
    const hz = depth / 2;
    const legH = Math.min(0.22, height * 0.1);
    const wallT = Math.min(0.12, width * 0.07);
    const bodyH = height - legH;

    const mesh = new MeshBuilder();

    // 다리 — 오븐은 바닥에서 띄워 놓는다(열이 바닥으로 가지 않게).
    mesh.material('metal');
    for (const sx of [1, -1]) {
      for (const sz of [1, -1]) {
        mesh.box(0.1, legH, 0.1, {
          at: [sx * (hx - 0.12), legH / 2, sz * (hz - 0.12)],
        });
      }
    }

    // 단열 본체 — 두꺼운 벽이 보이도록 앞면에 개구부 테두리를 남긴다.
    mesh.material('accent');
    mesh.box(width, bodyH, depth, {at: [0, legH + bodyH / 2, 0]});
    // 개구부(문 안쪽) — 어두운 프레임으로 깊이를 만든다.
    const openW = width - wallT * 2;
    const openH = bodyH - wallT * 2;
    mesh.material('frame');
    mesh.box(openW, openH, 0.06, {at: [0, legH + bodyH / 2, hz - 0.01]});

    // 문짝 — 힌지가 +X 모서리에 있고 바깥으로 열린다.
    const swing = door * (Math.PI * 0.55);
    const leafW = width * 0.98;
    const hingeX = hx;
    const cx = hingeX - Math.cos(swing) * (leafW / 2);
    const cz = hz + wallT / 2 + Math.sin(swing) * (leafW / 2);
    mesh.material('accent');
    mesh.box(leafW, bodyH * 0.94, wallT, {
      at: [cx, legH + bodyH / 2, cz],
      rotation: {y: -swing},
    });
    // 손잡이와 잠금 레버.
    mesh.material('metal');
    const handleT = leafW * 0.42;
    mesh.box(0.06, bodyH * 0.3, 0.06, {
      at: [
        hingeX - Math.cos(swing) * handleT,
        legH + bodyH / 2,
        hz + wallT + Math.sin(swing) * handleT,
      ],
      rotation: {y: -swing},
    });

    // 배기 덕트 — 지붕에서 위로. 이 기계가 열을 다룬다는 유일한 외형 단서다.
    mesh.material('metal');
    mesh.cylinder(width * 0.11, width * 0.11, height * 0.34, {
      at: [-hx * 0.45, height + height * 0.17, 0],
      segments: 14,
    });
    mesh.cylinder(width * 0.13, width * 0.13, 0.06, {
      at: [-hx * 0.45, height + height * 0.36, 0],
      segments: 14,
    });

    // 컨트롤 박스 — 앞면 +X 쪽 벽에 붙는다(문과 겹치지 않는 유일한 자리).
    mesh.material('metal');
    mesh.box(0.14, bodyH * 0.42, depth * 0.36, {
      at: [hx + 0.07, legH + bodyH * 0.62, -hz * 0.3],
    });
    mesh.material('glass');
    mesh.box(0.03, bodyH * 0.16, depth * 0.24, {
      at: [hx + 0.15, legH + bodyH * 0.7, -hz * 0.3],
    });

    // 고온 경고 띠.
    mesh.material('warning');
    mesh.box(width * 0.9, 0.08, 0.02, {
      at: [0, legH + bodyH * 0.06, -hz - 0.01],
    });

    return mesh.finish();
  },
};

export default industrialOven;
