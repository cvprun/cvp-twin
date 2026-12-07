import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  panelPlace,
  panelRotation,
  screenPanel,
  type ScreenPanelOptions,
} from '@/lib/twin/parametric/builders/screen-panel';
import {num} from '@/lib/twin/parametric/builders/shared';

const DEG2RAD = Math.PI / 180;

/** 화면 아래 버튼 수. 베젤 아랫단에 왼쪽부터 −w/4 · 0 · +w/4 자리에 선다. */
const HMI_BUTTON_COUNT = 3;

/**
 * HMI 조작반 — 페데스탈 위 스윙 암에 단 터치 패널.
 *
 * 설비 옆에 서서 보는 화면이라 위를 향해 젖혀 있고(기본 20°), 화면 아래 버튼
 * 열과 비상정지 버튼이 조작반임을 말해 준다. 화면 비율은 4:3 고정 — 산업용
 * HMI 규격(10.4"·12.1"·15") 이 그렇다.
 */
const hmiPanel: ParametricBuilder = {
  id: 'hmi-panel',
  nameKey: 'hmiPanel',
  category: 'prop',
  tags: ['hmi', 'operator', 'panel', 'touch', 'display', 'screen', 'pedestal'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.5,
      min: 0.25,
      max: 1,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.2,
      min: 0.8,
      max: 1.8,
      step: 0.05,
      unit: 'm',
    },
    tilt: {
      kind: 'number',
      labelKey: 'tilt',
      default: 20,
      min: 0,
      max: 45,
      step: 5,
      unit: 'deg',
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 0.5);
    const height = num(params.height, 1.2);
    const tilt = num(params.tilt, 20) * DEG2RAD;

    const screenH = width * 0.75;
    const bezel = 0.04;
    const armLength = 0.25;
    // 힌지는 하우징의 아래·뒤 모서리다. 화면 중심을 축으로 젖히면 45° 에서 하우징이
    // 브래킷에서 떠 버리므로, 힌지에서 화면 중심까지의 팔을 tilt 만큼 돌려 중심을 구한다.
    const hinge: [number, number, number] = [0, height + 0.1, armLength * 0.8];
    const armUp = screenH / 2 + bezel;
    const armBack = 0.06;
    const panel: ScreenPanelOptions = {
      center: [
        hinge[0],
        hinge[1] + armUp * Math.cos(tilt) + armBack * Math.sin(tilt),
        hinge[2] - armUp * Math.sin(tilt) + armBack * Math.cos(tilt),
      ],
      width,
      height: screenH,
      tilt,
      bezel,
      housingDepth: 0.08,
      bezelMaterial: 'frame',
      housingMaterial: 'metal',
    };
    const rotation = panelRotation(panel);

    const mesh = new MeshBuilder();

    // 페데스탈. 받침 · 기둥 · 앞으로 뻗은 암.
    mesh.material('metal');
    mesh.box(0.45, 0.02, 0.45, {at: [0, 0.01, 0]});
    mesh.material('frame');
    mesh.cylinder(0.04, 0.05, height - 0.02, {at: [0, 0.01 + (height - 0.02) / 2, 0]});
    mesh.box(0.05, 0.05, armLength, {at: [0, height, armLength / 2]});
    mesh.box(0.05, 0.12, 0.05, {at: [hinge[0], height + 0.06, hinge[2]]});

    screenPanel(mesh, panel);

    // 버튼 열 — 베젤 아랫단에 세 개. 베젤 앞면(로컬 z = 0)에서 약간 튀어나온다.
    mesh.material('accent');
    for (let index = 0; index < HMI_BUTTON_COUNT; index++) {
      const i = index - 1;
      mesh.box(0.04, 0.02, 0.012, {
        at: panelPlace(panel, [i * width * 0.25, -screenH / 2 - bezel / 2, 0.006]),
        rotation,
      });
    }
    // 비상정지 — 베젤 오른쪽 아래의 버섯 버튼. 축을 화면 법선에 맞춘다.
    mesh.material('warning');
    mesh.cylinder(0.035, 0.025, 0.03, {
      at: panelPlace(panel, [width / 2 - 0.02, -screenH / 2 - bezel / 2, 0.015]),
      rotation: {x: Math.PI / 2 - tilt},
      segments: 12,
    });

    return mesh.finish();
  },
};

export default hmiPanel;
