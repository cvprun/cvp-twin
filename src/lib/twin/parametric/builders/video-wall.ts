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
    screenPanel(mesh, panel);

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

    // 뒤쪽 지지 프레임 — 가로 레일 둘과 열마다의 세로 포스트.
    const railZ = backZ - 0.03;
    const postCount = Math.max(2, columns + 1);
    mesh.material('frame');
    for (const dy of [-0.35, 0.35]) {
      mesh.box(width + 0.1, 0.06, 0.06, {at: [0, centerY + height * dy, railZ]});
    }
    const postBottom = mount === 'stand' ? 0 : elevation - 0.05;
    const postTop = centerY + height / 2 + 0.05;
    for (let i = 0; i < postCount; i++) {
      const x = -width / 2 + (width * i) / (postCount - 1);
      const y0 = Math.max(0, postBottom);
      mesh.box(0.06, postTop - y0, 0.06, {at: [x, (y0 + postTop) / 2, railZ]});
    }
    if (mount === 'stand') {
      mesh.material('metal');
      for (const sx of [-1, 1]) {
        mesh.box(0.4, 0.03, 0.7, {at: [sx * (width / 2 - 0.2), 0.015, railZ + 0.1]});
      }
    }

    return mesh.finish();
  },
};

export default videoWall;
