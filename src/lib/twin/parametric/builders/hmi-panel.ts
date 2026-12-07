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

/** 화면 아래 기능 키 수. 키패드 턱에 왼쪽부터 −w/4 · 0 · +w/4 자리(비상정지 몫만큼 왼쪽으로 민다)에 선다. */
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
      bezelMaterial: 'rubber',
      housingMaterial: 'housing',
    };
    const rotation = panelRotation(panel);

    const mesh = new MeshBuilder();

    // 페데스탈 — 앵커 볼트 넷으로 박힌 받침판 · 밑동 플랜지 · 둥근 기둥 · 앞으로 뻗은 암. 기둥 뒤로 전원 케이블이
    // 내려간다.
    mesh.material('steel');
    mesh.bevelBox(0.45, 0.02, 0.45, {at: [0, 0.01, 0], bevel: 0.006});
    mesh.cylinder(0.075, 0.075, 0.02, {at: [0, 0.03, 0], segments: 16});
    mesh.material('chrome');
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        mesh.box(0.02, 0.012, 0.02, {at: [sx * 0.18, 0.026, sz * 0.18]});
      }
    }
    mesh.material('housing');
    mesh.cylinder(0.04, 0.05, height - 0.04, {
      at: [0, 0.04 + (height - 0.04) / 2, 0],
      segments: 16,
    });
    mesh.bevelBox(0.06, 0.06, armLength, {
      at: [0, height, armLength / 2],
      bevel: 0.012,
    });
    // 젖힘 힌지 — 세로 마디 위에 가로 축. 축이 하우징 아래 · 뒤 모서리(`hinge`)를 지난다.
    mesh.cylinder(0.03, 0.03, 0.1, {
      at: [hinge[0], height + 0.05, hinge[2]],
      segments: 12,
    });
    mesh.material('metal');
    mesh.cylinder(0.045, 0.045, 0.03, {at: [0, height - 0.04, 0], segments: 16});
    mesh.cylinder(0.018, 0.018, 0.11, {
      at: hinge,
      rotation: {z: Math.PI / 2},
      segments: 12,
    });
    mesh.material('rubber');
    mesh.cylinder(0.009, 0.009, height - 0.13, {
      at: [0, 0.1 + (height - 0.13) / 2, -0.052],
      segments: 6,
    });

    screenPanel(mesh, {...panel, badge: false});

    // 화면 아래 키패드 턱 — 기능 키 열과 비상정지가 여기 붙는다. 산업용 조작반의 앞면 배치다.
    const chinH = 0.06;
    const chinY = -screenH / 2 - bezel - chinH / 2 + 0.004;
    mesh.bevelBox(width + bezel * 2, chinH, 0.05, {
      at: panelPlace(panel, [0, chinY, -0.025]),
      rotation,
      bevel: 0.01,
      material: 'housing',
    });
    mesh.material('accent');
    for (let index = 0; index < HMI_BUTTON_COUNT; index++) {
      const i = index - 1;
      mesh.box(0.045, 0.022, 0.008, {
        at: panelPlace(panel, [i * width * 0.25 - 0.04, chinY, 0.003]),
        rotation,
      });
    }
    // 상태 표시등 둘 — 베젤 왼쪽 위.
    mesh.material('led');
    for (const k of [0, 1]) {
      mesh.box(0.01, 0.006, 0.004, {
        at: panelPlace(panel, [
          -width / 2 + 0.02 + k * 0.02,
          screenH / 2 + bezel / 2,
          0.002,
        ]),
        rotation,
      });
    }
    // 비상정지 — 턱 오른쪽의 노란 받침과 붉은 버섯 머리. 축을 화면 법선에 맞춘다.
    const stopX = width / 2 + bezel - 0.045;
    const normal = {x: Math.PI / 2 - tilt};
    mesh.material('warning');
    mesh.cylinder(0.034, 0.034, 0.006, {
      at: panelPlace(panel, [stopX, chinY, 0.003]),
      rotation: normal,
      segments: 12,
    });
    mesh.material('signal').lathe(
      [
        [0.015, 0],
        [0.015, 0.012],
        [0.026, 0.012],
        [0.026, 0.018],
        [0.017, 0.025],
        [0, 0.027],
      ],
      {at: panelPlace(panel, [stopX, chinY, 0.006]), rotation: normal, segments: 12}
    );

    return mesh.finish();
  },
};

export default hmiPanel;
