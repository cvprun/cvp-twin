import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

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
      housingMaterial: 'steel',
    };
    const backZ = panelBackZ(panel);

    const mesh = new MeshBuilder();
    screenPanel(mesh, panel);

    switch (mount) {
      case 'wall': {
        // 틸팅 브래킷. 패널 뒤의 VESA 세로 레일 둘(패널을 따라 젖혀짐) · 벽에 붙는 판 · 둘을 잇는 팔 넷. 벽판은
        // 앵커 볼트 넷으로 박혀 있다.
        const railX = Math.min(width * 0.16, 0.3);
        const railH = height * 0.55;
        mesh.material('metal');
        for (const sx of [-1, 1]) {
          mesh.bevelBox(0.04, railH, 0.02, {
            at: panelPlace(panel, [sx * railX, 0, backZ - 0.01]),
            rotation: {x: -tilt},
            bevel: 0.006,
          });
        }
        const wallZ = panelPlace(panel, [0, 0, backZ - 0.08])[2];
        const plateW = width * 0.3;
        const plateH = height * 0.3;
        const centerY = panel.center[1];
        for (const sx of [-1, 1]) {
          for (const dy of [-0.3, 0.3]) {
            const from: Vec3 = [sx * railX, centerY + plateH * dy, wallZ + 0.01];
            const to = panelPlace(panel, [sx * railX, railH * dy * 0.6, backZ - 0.02]);
            mesh.beam(from, to, 0.025, {depth: 0.012});
          }
        }
        mesh.bevelBox(plateW, plateH, 0.02, {at: [0, centerY, wallZ], bevel: 0.005});
        mesh.material('steel');
        for (const sx of [-1, 1]) {
          for (const sy of [-1, 1]) {
            mesh.cylinder(0.012, 0.012, 0.008, {
              at: [
                sx * (plateW / 2 - 0.03),
                centerY + sy * (plateH / 2 - 0.03),
                wallZ + 0.013,
              ],
              rotation: {x: Math.PI / 2},
              segments: 6,
            });
          }
        }
        break;
      }
      case 'stand': {
        // 바닥 스탠드. 레벨링 발 넷 위의 받침판, 기둥 둘, 패널을 거는 VESA 가로대와 아래 보강대 — 큰 화면일수록
        // 넓게 선다.
        const postZ = panelPlace(panel, [0, 0, backZ - 0.03])[2];
        const postTop = panel.center[1] + height * 0.3;
        const baseW = width * 0.7;
        const footH = 0.012;
        mesh.material('rubber');
        for (const sx of [-1, 1]) {
          for (const sz of [-1, 1]) {
            mesh.cylinder(0.022, 0.026, footH, {
              at: [sx * (baseW / 2 - 0.05), footH / 2, postZ + sz * 0.22],
              segments: 10,
            });
          }
        }
        mesh.material('steel');
        mesh.bevelBox(baseW, 0.03, 0.55, {at: [0, footH + 0.015, postZ], bevel: 0.01});
        mesh.material('frame');
        for (const sx of [-1, 1]) {
          mesh.bevelBox(0.06, postTop - footH - 0.03, 0.05, {
            at: [sx * width * 0.25, (postTop + footH + 0.03) / 2, postZ],
            bevel: 0.012,
          });
          // 기둥 밑동의 삼각 보강판.
          mesh.extrude(
            [
              [-0.04, 0],
              [0.04, 0],
              [0, 0.12],
            ],
            0.01,
            {
              at: [sx * width * 0.25, footH + 0.03, postZ],
              rotation: {y: Math.PI / 2},
            }
          );
        }
        mesh.material('metal');
        mesh.bevelBox(width * 0.5 + 0.06, 0.06, 0.03, {
          at: [0, panel.center[1], postZ],
          bevel: 0.008,
        });
        mesh.box(width * 0.5, 0.03, 0.025, {
          at: [0, Math.min(0.35, postTop * 0.3), postZ],
        });
        break;
      }
      case 'ceiling': {
        // 행거 두 가닥. 하우징 윗면의 고정쇠에서 굵은 바깥관 · 가는 안쪽관(높이 조절)으로 곧게 올라가 둥근 천장
        // 플랜지에 닿는다.
        for (const sx of [-1, 1]) {
          const foot = panelPlace(panel, [sx * width * 0.3, height / 2 + bezel, -0.05]);
          const top = foot[1] + hangerLength;
          mesh.material('metal');
          mesh.bevelBox(0.05, 0.03, 0.05, {
            at: [foot[0], foot[1] + 0.015, foot[2]],
            bevel: 0.006,
          });
          mesh.material('chrome');
          mesh.cylinder(0.012, 0.012, hangerLength, {
            at: [foot[0], foot[1] + hangerLength / 2, foot[2]],
            segments: 10,
          });
          mesh.material('steel');
          const sleeve = Math.min(0.5, hangerLength * 0.5);
          mesh.cylinder(0.018, 0.018, sleeve, {
            at: [foot[0], top - 0.01 - sleeve / 2, foot[2]],
            segments: 10,
          });
          mesh.material('metal');
          mesh.cylinder(0.06, 0.06, 0.02, {at: [foot[0], top, foot[2]], segments: 16});
        }
        break;
      }
    }

    return mesh.finish();
  },
};

export default displayPanel;
