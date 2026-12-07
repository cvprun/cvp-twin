import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 조작 콘솔 / HMI 페데스탈.
 *
 * 사람이 서서 라인을 조작하는 자리다. 경사 상판이 이 물건의 정체성이라
 * (workbench 의 평평한 상판과 구분되는 지점) 각도를 눈에 띄게 준다.
 */
const controlConsole: ParametricBuilder = {
  id: 'control-console',
  nameKey: 'controlConsole',
  category: 'sensor',
  tags: ['console', 'hmi', 'operator', 'panel', 'control'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.1,
      min: 0.6,
      max: 2.4,
      step: 0.05,
      unit: 'm',
    },
    screens: {kind: 'integer', labelKey: 'screens', default: 2, min: 1, max: 4},
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.1);
    const screens = Math.min(4, int(params.screens, 2));

    const depth = 0.6;
    const bodyH = 0.95;
    const hz = depth / 2;
    const deskTilt = 0.32;

    const mesh = new MeshBuilder();

    // 하부 함체 — 앞으로 약간 들어간 발끝 공간(토킥)이 있어야 사람이 붙어 선다.
    mesh.material('accent');
    mesh.box(width, bodyH - 0.12, depth * 0.9, {
      at: [0, 0.12 + (bodyH - 0.12) / 2, -depth * 0.03],
    });
    mesh.material('frame');
    mesh.box(width * 0.96, 0.12, depth * 0.72, {
      at: [0, 0.06, -depth * 0.1],
    });

    // 경사 조작면 — 버튼·셀렉터가 놓이는 판.
    mesh.material('metal');
    mesh.box(width, 0.06, depth * 0.55, {
      at: [0, bodyH + 0.06, hz * 0.28],
      rotation: {x: -deskTilt},
    });
    // 버튼 세 줄 + 비상정지.
    mesh.material('frame');
    for (let row = 0; row < 2; row++) {
      for (let i = 0; i < 4; i++) {
        const x = -width * 0.3 + (i * width * 0.6) / 3;
        const t = 0.1 + row * 0.16;
        mesh.cylinder(0.022, 0.022, 0.03, {
          at: [
            x,
            bodyH + 0.09 + Math.sin(deskTilt) * (depth * t),
            hz * 0.28 + Math.cos(deskTilt) * (depth * (0.2 - t)),
          ],
          rotation: {x: -deskTilt},
          segments: 8,
        });
      }
    }
    mesh.material('warning');
    mesh.cylinder(0.045, 0.045, 0.035, {
      at: [
        width * 0.38,
        bodyH + 0.1 + Math.sin(deskTilt) * depth * 0.1,
        hz * 0.28 + Math.cos(deskTilt) * depth * 0.1,
      ],
      rotation: {x: -deskTilt},
      segments: 10,
    });

    // 모니터 — 뒤쪽에 세워 붙는다. 대수만큼 좌우로 나눠 배치한다.
    const screenW = Math.min(0.42, (width * 0.94) / screens);
    for (let i = 0; i < screens; i++) {
      const x = -width * 0.47 + screenW * (i + 0.5);
      mesh.material('frame');
      mesh.box(0.06, 0.28, 0.06, {at: [x, bodyH + 0.2, -hz * 0.6]});
      mesh.material('accent');
      mesh.box(screenW * 0.92, screenW * 0.6, 0.05, {
        at: [x, bodyH + 0.5, -hz * 0.6],
        rotation: {x: 0.18},
      });
      mesh.material('glass');
      mesh.box(screenW * 0.84, screenW * 0.52, 0.02, {
        at: [x, bodyH + 0.5, -hz * 0.6 + 0.04],
        rotation: {x: 0.18},
      });
    }

    return mesh.finish();
  },
};

export default controlConsole;
