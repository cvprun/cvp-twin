import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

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
    // EUR 의 144mm 는 하판 22 + 블록 78 + 스트링어 22 + 상판 22 의 합이다.
    // 높이를 바꿔도 이 비율을 유지해야 포켓 높이가 지게차 포크에 맞아 보인다.
    const k = height / 0.144;
    const boardT = 0.022 * k;
    const blockH = 0.078 * k;
    const kx = length / 1.2;
    const kz = width / 0.8;
    const edgeZ = 0.1 * kz;
    const midZ = 0.145 * kz;
    const blockX = 0.145 * kx;
    const rows = [
      {z: -(width / 2 - edgeZ / 2), w: edgeZ},
      {z: 0, w: midZ},
      {z: width / 2 - edgeZ / 2, w: edgeZ},
    ];

    // 하판 3장 — 가장자리는 좁고 가운데만 넓은 실물 배치를 그대로 따른다.
    mesh.material('frame');
    for (const row of rows) {
      mesh.box(length, boardT, row.w, {at: [0, boardT / 2, row.z]});
    }

    // 블록 9개. 3x3 이라야 네 방향 어디로도 포크가 들어가는 형상이 나온다.
    mesh.material('accent');
    const blockY = boardT + blockH / 2;
    for (const row of rows) {
      for (const x of [-(length / 2 - blockX / 2), 0, length / 2 - blockX / 2]) {
        mesh.box(blockX, blockH, row.w, {at: [x, blockY, row.z]});
      }
    }

    mesh.material('frame');
    const stringerY = boardT + blockH + boardT / 2;
    for (const row of rows) {
      mesh.box(length, boardT, row.w, {at: [0, stringerY, row.z]});
    }

    const deckY = height - boardT / 2;
    const deckX = Math.min(0.145 * kx, (length / deckBoards) * 0.7);
    const pitch = (length - deckX) / (deckBoards - 1);
    const chamfer = Math.min(0.012, boardT * 0.45, deckX * 0.25);
    for (let i = 0; i < deckBoards; i++) {
      const x = -length / 2 + deckX / 2 + pitch * i;
      const outer = i === 0 || i === deckBoards - 1;
      if (!outer) {
        mesh.box(deckX, boardT, width, {at: [x, deckY, 0]});
        continue;
      }
      // 양 끝 판재는 바깥 윗모서리를 깎는다. 실물의 모따기이면서, 위에서 내려다볼
      // 때 팔레트의 앞뒤 끝을 잡아 주는 유일한 음영이다.
      const profile: [number, number][] =
        i === 0
          ? [
              [-deckX / 2, -boardT / 2],
              [deckX / 2, -boardT / 2],
              [deckX / 2, boardT / 2],
              [-deckX / 2 + chamfer, boardT / 2],
              [-deckX / 2, boardT / 2 - chamfer],
            ]
          : [
              [-deckX / 2, -boardT / 2],
              [deckX / 2, -boardT / 2],
              [deckX / 2, boardT / 2 - chamfer],
              [deckX / 2 - chamfer, boardT / 2],
              [-deckX / 2, boardT / 2],
            ];
      mesh.extrude(profile, width, {at: [x, deckY, 0]});
    }

    // 블록 옆면의 낙인. 팔레트를 규격품으로 읽게 하는 거의 유일한 표식이라
    // 정점을 조금 써서라도 남긴다.
    mesh.material('warning');
    const brandR = Math.min(0.045, blockH * 0.4);
    for (const sx of [1, -1]) {
      mesh.cylinder(brandR, brandR, 0.006, {
        at: [sx * (length / 2 + 0.002), blockY, 0],
        rotation: {z: Math.PI / 2},
        segments: 14,
      });
    }

    return mesh.finish();
  },
};

export default pallet;
