import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  ASPECT_OPTIONS,
  aspectRatio,
  panelBackZ,
  panelPlace,
  screenPanel,
  type ScreenPanelOptions,
} from '@/lib/twin/parametric/builders/screen-panel';
import {num, pick} from '@/lib/twin/parametric/builders/shared';

const MOUNTS = ['wall', 'stand', 'ceiling'] as const;
const DEG2RAD = Math.PI / 180;

/**
 * 디스플레이 패널 — 벽걸이·스탠드·천장 행거 중 하나로 거는 대형 화면.
 *
 * 안돈 보드가 "상태색이 얹히는 판" 이라면 이것은 **그림이 얹히는 판** 이다.
 * 화면 자체가 이 에셋의 전부라 파라미터도 화면 크기·비율·거는 방식뿐이고,
 * 무엇을 걸지는 `screen_image` 바인딩이 정한다.
 */
const displayPanel: ParametricBuilder = {
  id: 'display-panel',
  nameKey: 'displayPanel',
  category: 'prop',
  tags: ['display', 'screen', 'video', 'signage', 'tv', 'monitor'],
  params: {
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1.6,
      min: 0.4,
      max: 6,
      step: 0.05,
      unit: 'm',
    },
    aspect: {
      kind: 'enum',
      labelKey: 'aspect',
      default: 'wide',
      options: ASPECT_OPTIONS,
    },
    mount: {kind: 'enum', labelKey: 'mount', default: 'wall', options: MOUNTS},
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1.6,
      min: 0,
      max: 6,
      step: 0.05,
      unit: 'm',
    },
    tilt: {
      kind: 'number',
      labelKey: 'tilt',
      default: 0,
      min: -30,
      max: 30,
      step: 5,
      unit: 'deg',
    },
    hangerLength: {
      kind: 'number',
      labelKey: 'hangerLength',
      default: 0.6,
      min: 0.1,
      max: 4,
      step: 0.1,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const width = num(params.width, 1.6);
    const aspect = pick(params.aspect, ASPECT_OPTIONS, 'wide');
    const mount = pick(params.mount, MOUNTS, 'wall');
    const elevation = num(params.elevation, 1.6);
    const tilt = num(params.tilt, 0) * DEG2RAD;
    const hangerLength = num(params.hangerLength, 0.6);

    const height = width * aspectRatio(aspect);
    const bezel = 0.03;
    const panel: ScreenPanelOptions = {
      center: [0, elevation + height / 2, 0],
      width,
      height,
      tilt,
      bezel,
      housingDepth: 0.06,
    };
    const backZ = panelBackZ(panel);

    const mesh = new MeshBuilder();
    screenPanel(mesh, panel);

    switch (mount) {
      case 'wall': {
        // 틸팅 브래킷 — 패널을 따라 젖혀지는 판과, 벽에 붙어 서 있는 판.
        mesh.material('metal');
        mesh.box(width * 0.35, height * 0.45, 0.02, {
          at: panelPlace(panel, [0, 0, backZ - 0.01]),
          rotation: {x: -tilt},
        });
        const wallZ = panelPlace(panel, [0, 0, backZ - 0.08])[2];
        mesh.box(width * 0.3, height * 0.3, 0.02, {at: [0, panel.center[1], wallZ]});
        break;
      }
      case 'stand': {
        // 바닥 스탠드. 화면 폭에 비례하는 받침과 기둥 둘 — 큰 화면일수록 넓게 선다.
        const postZ = panelPlace(panel, [0, 0, backZ - 0.03])[2];
        const postTop = panel.center[1] + height * 0.3;
        mesh.material('metal');
        mesh.box(width * 0.7, 0.03, 0.55, {at: [0, 0.015, postZ]});
        mesh.material('frame');
        for (const sx of [-1, 1]) {
          mesh.box(0.05, postTop, 0.05, {at: [sx * width * 0.25, postTop / 2, postZ]});
        }
        mesh.box(width * 0.5 + 0.05, 0.05, 0.05, {at: [0, panel.center[1], postZ]});
        break;
      }
      case 'ceiling': {
        // 행거 두 가닥. 하우징 윗면에서 곧게 올라가 천장 판에 닿는다.
        mesh.material('metal');
        for (const sx of [-1, 1]) {
          const foot = panelPlace(panel, [sx * width * 0.3, height / 2 + bezel, -0.05]);
          mesh.cylinder(0.012, 0.012, hangerLength, {
            at: [foot[0], foot[1] + hangerLength / 2, foot[2]],
            segments: 10,
          });
          mesh.box(0.12, 0.02, 0.12, {at: [foot[0], foot[1] + hangerLength, foot[2]]});
        }
        break;
      }
    }

    return mesh.finish();
  },
};

export default displayPanel;
