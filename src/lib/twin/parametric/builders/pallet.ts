import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

export interface EuroPalletOptions {
  /** 길이(+X). */
  length: number;
  /** 폭(Z). */
  width: number;
  /** 전체 높이. 판재 · 블록이 EUR 의 비율대로 함께 자란다. */
  height: number;
  /** 상판 판재 수. */
  deckBoards?: number;
  /** 바닥 높이. 적층한 화물 밑에 깔 때 쓴다. */
  y?: number;
  /** 블록 옆면의 낙인. 화물에 가려 보이지 않는 자리라면 끈다. */
  stamps?: boolean;
}

/**
 * EUR 팔레트 한 장을 그린다. 화물을 얹는 다른 빌더(나무 상자 · 드럼)도 같은 팔레트를 깔아야 창고 씬에서 같은 물건으로
 * 읽히므로 여기서 내보낸다.
 *
 * 짜임은 실물 그대로 하판 3장(길이 방향) → 블록 9개 → 가로 판재 3장(폭 방향) → 상판(길이 방향)이다. 판재 사이의 틈과
 * 층마다 방향이 바뀌는 결이 있어야 민짜 판이 아니라 목재 팔레트로 읽힌다.
 */
export function euroPallet(mesh: MeshBuilder, options: EuroPalletOptions): void {
  const {length, width, height, deckBoards = 5, y = 0, stamps = true} = options;
  // EUR 의 144mm 는 하판 22 + 블록 78 + 가로 판재 22 + 상판 22 의 합이다.
  // 높이를 바꿔도 이 비율을 유지해야 포켓 높이가 지게차 포크에 맞아 보인다.
  const k = height / 0.144;
  const boardT = 0.022 * k;
  const blockH = 0.078 * k;
  const kx = length / 1.2;
  const kz = width / 0.8;
  const blockX = 0.145 * kx;
  const rows = [
    {z: -(width / 2 - (0.1 * kz) / 2), w: 0.1 * kz},
    {z: 0, w: 0.145 * kz},
    {z: width / 2 - (0.1 * kz) / 2, w: 0.1 * kz},
  ];
  const xs = [-(length / 2 - blockX / 2), 0, length / 2 - blockX / 2];

  mesh.material('wood');
  // 하판 3장 — 가장자리는 좁고 가운데만 넓은 실물 배치를 그대로 따른다.
  for (const row of rows) {
    mesh.box(length, boardT, row.w, {at: [0, y + boardT / 2, row.z]});
  }
  // 블록 9개. 3x3 이라야 네 방향 어디로도 포크가 들어가는 형상이 나온다. 블록을 판재보다 조금 들이면 판 끝이
  // 블록 위로 내민 단이 생겨 층이 갈린다.
  const blockY = y + boardT + blockH / 2;
  const inset = Math.min(0.004, blockX * 0.05);
  for (const row of rows) {
    for (const x of xs) {
      mesh.box(blockX - inset * 2, blockH, row.w - inset * 2, {at: [x, blockY, row.z]});
    }
  }
  // 가로 판재 — 블록 세 줄을 폭 방향으로 묶는다.
  const crossY = y + boardT + blockH + boardT / 2;
  for (const x of xs) {
    mesh.box(blockX, boardT, width, {at: [x, crossY, 0]});
  }

  // 상판 — 바깥 두 장과 가운데 한 장은 넓고 나머지는 좁은 EUR 배치. 판마다 윗모서리를 깎아, 위에서 내려다볼 때
  // 판재 줄이 빛으로 갈린다.
  const n = Math.max(2, Math.round(deckBoards));
  const wide = Math.min(0.145 * kz, (width / n) * 0.9);
  const narrow = wide * 0.72;
  const boards = Array.from({length: n}, (_, i) =>
    i === 0 || i === n - 1 || (n % 2 === 1 && i === (n - 1) / 2) ? wide : narrow
  );
  const gap = (width - boards.reduce((sum, w) => sum + w, 0)) / (n - 1);
  const deckY = y + height - boardT / 2;
  const chamfer = Math.min(0.004 * k, narrow * 0.2);
  let z = -width / 2;
  for (const w of boards) {
    const h = boardT / 2;
    mesh.extrude(
      [
        [-w / 2, -h],
        [w / 2, -h],
        [w / 2, h - chamfer],
        [w / 2 - chamfer, h],
        [-w / 2 + chamfer, h],
        [-w / 2, h - chamfer],
      ],
      length,
      {at: [0, deckY, z + w / 2], rotation: {y: Math.PI / 2}}
    );
    z += w + gap;
  }

  if (stamps) {
    // 긴 옆면 블록의 낙인(EPAL 타원 · IPPC 표). 팔레트를 규격품으로 읽게 하는 거의 유일한 표식이라 정점을 조금
    // 써서라도 남긴다. 블록 면에서 띄워 z-fight 를 피한다.
    mesh.material('rubber');
    const stampW = Math.min(0.075 * kx, blockX * 0.55);
    const stampH = blockH * 0.34;
    for (const sz of [1, -1]) {
      const face = sz * (width / 2 - inset + 0.0015);
      for (const x of xs) {
        const centre = x === 0;
        mesh.box(
          centre ? stampW : stampW * 0.7,
          centre ? stampH : stampH * 0.6,
          0.003,
          {
            at: [x, blockY, face],
          }
        );
      }
    }
  }
}

/**
 * 맨 EUR 팔레트.
 *
 * 길이는 +X, 폭은 Z, 바닥은 y = 0 이다. 창고 바닥에 흩어 놓는 소품이라
 * 단독으로도 쓰이고 다른 화물 밑에도 깔리므로, 상판만이 아니라 블록과
 * 하판까지 만든다 — 지게차 포켓이 뚫려 보이는지가 팔레트의 전부다.
 */
const pallet: ParametricBuilder = {
  id: 'pallet',
  nameKey: 'pallet',
  category: 'storage',
  tags: ['pallet', 'euro', 'floor'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 1.2,
      min: 0.6,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 0.8,
      min: 0.4,
      max: 1.4,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.144,
      min: 0.08,
      max: 0.25,
      step: 0.002,
      unit: 'm',
    },
    deckBoards: {kind: 'integer', labelKey: 'deckBoards', default: 5, min: 4, max: 9},
  },
  build(params: ParamValues) {
    const length = num(params.length, 1.2);
    const width = num(params.width, 0.8);
    const height = num(params.height, 0.144);
    const deckBoards = Math.min(9, Math.max(4, int(params.deckBoards, 5)));

    const mesh = new MeshBuilder();
    euroPallet(mesh, {length, width, height, deckBoards});
    return mesh.finish();
  },
};

export default pallet;
