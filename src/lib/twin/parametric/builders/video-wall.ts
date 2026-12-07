import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {
  ASPECT_OPTIONS,
  aspectRatio,
  panelBackZ,
  screenPanel,
  type ScreenPanelOptions,
} from '@/lib/twin/parametric/builders/screen-panel';
import {int, num, pick} from '@/lib/twin/parametric/builders/shared';

const MOUNTS = ['wall', 'stand'] as const;

/**
 * 비디오 월 — 타일 격자로 짠 대형 화면.
 *
 * 화면은 **하나** 로 기록한다. 타일마다 사각형을 내면 뷰어가 영상을 타일 수만큼
 * 잘라 붙여야 하는데, 비디오 월의 쓸모는 영상 하나가 벽 전체를 채우는 것이라
 * 벽 전체가 한 화면이고 타일 이음매는 그 위에 얹는 격자선일 뿐이다.
 */
const videoWall: ParametricBuilder = {
  id: 'video-wall',
  nameKey: 'videoWall',
  category: 'prop',
  tags: ['video', 'wall', 'display', 'screen', 'led', 'signage', 'control-room'],
  params: {
    columns: {kind: 'integer', labelKey: 'columns', default: 3, min: 1, max: 8},
    rows: {kind: 'integer', labelKey: 'rows', default: 2, min: 1, max: 6},
    tileWidth: {
      kind: 'number',
      labelKey: 'tileWidth',
      default: 0.9,
      min: 0.3,
      max: 2,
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
      default: 0.8,
      min: 0,
      max: 5,
      step: 0.05,
      unit: 'm',
    },
  },
  build(params: ParamValues) {
    const columns = Math.min(8, int(params.columns, 3));
    const rows = Math.min(6, int(params.rows, 2));
    const tileWidth = num(params.tileWidth, 0.9);
    const aspect = pick(params.aspect, ASPECT_OPTIONS, 'wide');
    const mount = pick(params.mount, MOUNTS, 'wall');
    const elevation = num(params.elevation, 0.8);

    const tileHeight = tileWidth * aspectRatio(aspect);
    const width = columns * tileWidth;
    const height = rows * tileHeight;
    const panel: ScreenPanelOptions = {
      center: [0, elevation + height / 2, 0],
      width,
      height,
      bezel: 0.02,
      housingDepth: 0.08,
      bezelMaterial: 'frame',
    };
    const centerY = panel.center[1];
    const backZ = panelBackZ(panel);

    const mesh = new MeshBuilder();
    // 하우징은 공용 패널 대신 타일마다 따로 그린다 — 뒤에서 보면 비디오 월은 한 장의 판이 아니라 모니터 함
    // 여러 개를 맞붙인 것이다.
    screenPanel(mesh, {...panel, housingDepth: 0});
    const cabinetDepth = panel.housingDepth ?? 0.08;
    mesh.material('steel');
    for (let c = 0; c < columns; c++) {
      for (let r = 0; r < rows; r++) {
        mesh.bevelBox(tileWidth - 0.02, tileHeight - 0.02, cabinetDepth, {
          at: [
            -width / 2 + (c + 0.5) * tileWidth,
            elevation + (r + 0.5) * tileHeight,
            backZ + cabinetDepth / 2,
          ],
          bevel: Math.min(0.012, tileHeight * 0.1),
        });
      }
    }

    // 타일 이음매. 화면 평면(z = 0.012)보다 앞에 두어 영상 위로 격자가 보인다.
    mesh.material('frame');
    const seamZ = 0.017;
    for (let c = 1; c < columns; c++) {
      const x = -width / 2 + c * tileWidth;
      mesh.box(0.008, height, 0.006, {at: [x, centerY, seamZ]});
    }
    for (let r = 1; r < rows; r++) {
      const y = elevation + r * tileHeight;
      mesh.box(width, 0.008, 0.006, {at: [0, y, seamZ]});
    }

    // 뒤쪽 지지 프레임 — 가로 레일 둘과 열마다의 세로 포스트. 레일과 포스트가 만나는 곳마다 위아래로 죔쇠를
    // 물리고, 아래 레일 위 가운데에 전원 · 신호 분배함을 단다.
    const railZ = backZ - 0.03;
    const postCount = Math.max(2, columns + 1);
    const railYs = [-0.35, 0.35].map(dy => centerY + height * dy);
    mesh.material('frame');
    for (const y of railYs) {
      mesh.box(width + 0.1, 0.06, 0.06, {at: [0, y, railZ]});
    }
    const postBottom = mount === 'stand' ? 0 : elevation - 0.05;
    const postTop = centerY + height / 2 + 0.05;
    const postXs: number[] = [];
    for (let i = 0; i < postCount; i++) {
      postXs.push(-width / 2 + (width * i) / (postCount - 1));
    }
    const y0 = Math.max(0, postBottom);
    for (const x of postXs) {
      mesh.box(0.06, postTop - y0, 0.06, {at: [x, (y0 + postTop) / 2, railZ]});
    }
    mesh.material('metal');
    for (const x of postXs) {
      for (const y of railYs) {
        for (const side of [-1, 1]) {
          mesh.box(0.1, 0.012, 0.064, {at: [x, y + side * 0.036, railZ]});
        }
      }
    }
    const boxH = Math.min(0.15, height * 0.2);
    mesh.bevelBox(Math.min(0.4, width * 0.3), boxH, 0.05, {
      at: [
        postXs.length > 2 ? (postXs[0] + postXs[1]) / 2 : 0,
        railYs[0] + 0.03 + 0.012 + boxH / 2,
        railZ,
      ],
      bevel: 0.008,
      material: 'housing',
    });
    if (mount === 'stand') {
      // 바닥 발 둘 — 받침판, 뒤에서 끝 포스트를 잡는 사선 버팀대, 레벨링 패드.
      for (const sx of [-1, 1]) {
        const footX = sx * (width / 2 - 0.2);
        const footZ = railZ + 0.1;
        mesh.material('steel');
        mesh.bevelBox(0.4, 0.03, 0.7, {at: [footX, 0.027, footZ], bevel: 0.008});
        mesh.material('frame');
        mesh.beam(
          [sx * (width / 2), 0.04, footZ - 0.32],
          [sx * (width / 2), 0.5, railZ - 0.03],
          0.04
        );
        mesh.material('rubber');
        for (const dz of [-0.3, 0.3]) {
          mesh.cylinder(0.025, 0.03, 0.012, {
            at: [footX, 0.006, footZ + dz],
            segments: 10,
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default videoWall;
