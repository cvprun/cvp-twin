import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 키오스크 — 세로 화면을 단 바닥 설치형 토템.
 *
 * 공장 로비·출입구에서 안내 영상을 반복 재생하는 물건이다. 화면 비율은 세로로 고정한다 —
 * 토템의 실루엣이 곧 세로 화면이라, 비율을 열면 같은 이름의 다른 물건이 된다.
 * 양면 옵션은 통로 한가운데 설 때를 위한 것이고, 두 화면이 같은 영상을 튼다.
 */
const kiosk: ParametricBuilder = {
  id: 'kiosk',
  nameKey: 'kiosk',
  category: 'prop',
  tags: ['kiosk', 'totem', 'display', 'screen', 'video', 'signage', 'lobby'],
  params: {
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.9,
      min: 1.2,
      max: 2.6,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.6,
      min: 0.3,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    doubleSided: {kind: 'boolean', labelKey: 'doubleSided', default: false},
  },
  build(params: ParamValues) {
    const height = num(params.height, 1.9);
    const width = num(params.width, 0.6);
    const doubleSided = bool(params.doubleSided, false);

    const plinthH = 0.08;
    const bodyDepth = 0.14;
    const screenW = width * 0.86;
    // 세로 화면. 본체 높이의 55% 를 넘지 않되, 폭 대비 16:9 세로보다 길어지지 않는다 —
    // 낮고 넓은 토템에서 화면이 정사각형에 가까워지는 것을 막는다.
    const screenH = Math.min(height * 0.55, (screenW * 16) / 9);
    const screenY = height * 0.58;
    const frontZ = bodyDepth / 2;

    const mesh = new MeshBuilder();

    mesh.material('frame');
    mesh.box(width * 1.15, plinthH, 0.5, {at: [0, plinthH / 2, 0]});
    mesh.material('metal');
    mesh.box(width, height - plinthH - 0.06, bodyDepth, {
      at: [0, plinthH + (height - plinthH - 0.06) / 2, 0],
    });
    mesh.material('accent');
    mesh.box(width, 0.06, bodyDepth + 0.02, {at: [0, height - 0.03, 0]});

    const faces: {z: number; yaw: number}[] = [{z: 1, yaw: 0}];
    if (doubleSided) {
      faces.push({z: -1, yaw: Math.PI});
    }
    for (const face of faces) {
      const rotation = {y: face.yaw};
      mesh.material('rubber');
      mesh.box(screenW + 0.04, screenH + 0.04, 0.01, {
        at: [0, screenY, face.z * (frontZ + 0.005)],
        rotation,
      });
      mesh.screen(screenW, screenH, {
        at: [0, screenY, face.z * (frontZ + 0.02)],
        rotation,
      });
      // 스피커 그릴. 화면 아래 띠 하나가 토템을 "안내 장치" 로 읽히게 한다.
      mesh.material('frame');
      mesh.box(screenW * 0.6, 0.05, 0.005, {
        at: [0, screenY - screenH / 2 - 0.12, face.z * (frontZ + 0.0025)],
        rotation,
      });
    }

    return mesh.finish();
  },
};

export default kiosk;
