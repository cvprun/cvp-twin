import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 팔레트에 쌓은 목재 수송 상자.
 *
 * 상자 폭은 +X, 깊이는 Z, 바닥은 y = 0 이다. 창고 씬을 채우는 "화물" 역할이라
 * 설비와 달리 완벽히 정렬되면 오히려 가짜로 보인다 — 그래서 단마다 조금씩
 * 어긋나게 쌓는다.
 */
const cratePallet: ParametricBuilder = {
  id: 'crate-pallet',
  nameKey: 'cratePallet',
  category: 'storage',
  tags: ['crate', 'box', 'goods', 'stack'],
  params: {
    crateWidth: {
      kind: 'number',
      labelKey: 'crateWidth',
      default: 1,
      min: 0.3,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
    crateDepth: {
      kind: 'number',
      labelKey: 'crateDepth',
      default: 0.8,
      min: 0.3,
      max: 1.6,
      step: 0.05,
      unit: 'm',
    },
    crateHeight: {
      kind: 'number',
      labelKey: 'crateHeight',
      default: 0.5,
      min: 0.2,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    stack: {kind: 'integer', labelKey: 'stack', default: 2, min: 1, max: 6},
    withPallet: {kind: 'boolean', labelKey: 'withPallet', default: true},
  },
  build(params: ParamValues) {
    const crateWidth = num(params.crateWidth, 1);
    const crateDepth = num(params.crateDepth, 0.8);
    const crateHeight = num(params.crateHeight, 0.5);
    // 상자 하나가 15 개 남짓의 파트라 단 수 상한을 반드시 지켜야 한다.
    const stack = Math.min(6, int(params.stack, 2));
    const withPallet = bool(params.withPallet, true);

    const mesh = new MeshBuilder();
    const corners = [
      [1, 1],
      [1, -1],
      [-1, 1],
      [-1, -1],
    ] as const;
    const palletH = 0.144;
    const stackBase = withPallet ? palletH : 0;

    if (withPallet) {
      // 화물보다 작은 팔레트도 현장에는 있지만 씬에서는 상자가 허공에 뜬 것처럼
      // 보인다. 최소 EUR 규격을 지키고 화물보다 조금 크게 잡는다.
      const palletL = Math.max(1.2, crateWidth + 0.08);
      const palletW = Math.max(0.8, crateDepth + 0.08);
      const boardT = 0.022;
      // 스트링어 층은 상자에 완전히 가리므로 블록 높이에 흡수시킨다.
      const blockH = palletH - boardT * 2;
      const zRow = palletW / 2 - 0.06;

      mesh.material('frame');
      for (let i = 0; i < 5; i++) {
        const x = -palletL / 2 + 0.07 + (i * (palletL - 0.14)) / 4;
        mesh.box(0.12, boardT, palletW, {at: [x, palletH - boardT / 2, 0]});
      }
      for (const z of [-zRow, 0, zRow]) {
        mesh.box(palletL, boardT, 0.12, {at: [0, boardT / 2, z]});
      }
      mesh.material('accent');
      for (const z of [-zRow, 0, zRow]) {
        for (const x of [-(palletL / 2 - 0.07), 0, palletL / 2 - 0.07]) {
          mesh.box(0.14, blockH, 0.11, {at: [x, boardT + blockH / 2, z]});
        }
      }
    }

    // 띠장 굵기는 작은 상자에서도 몸통을 삼키지 않도록 세 변 모두로 제한한다.
    const batten = Math.min(
      0.055,
      crateHeight * 0.18,
      crateWidth * 0.14,
      crateDepth * 0.14
    );
    const labelH = Math.min(0.16, crateHeight * 0.4);
    const labelD = Math.min(0.24, crateDepth * 0.4);

    for (let i = 0; i < stack; i++) {
      const baseY = stackBase + crateHeight * i;
      const skew = i % 2 === 0 ? 1 : -1;
      const yaw = skew * 0.035;
      const c = Math.cos(yaw);
      const s = Math.sin(yaw);
      const ox = skew * 0.018;
      const oz = skew * -0.012;
      // box() 의 Y 회전과 같은 식으로 파트 위치도 돌린다. 위치를 안 돌리면
      // 띠장만 제자리에 남아 상자가 분해된 것처럼 보인다.
      const at = (dx: number, dy: number, dz: number): [number, number, number] => [
        ox + dx * c + dz * s,
        baseY + dy,
        oz - dx * s + dz * c,
      ];
      const rotation = {y: yaw};

      mesh.material('accent');
      mesh.box(crateWidth - 0.02, crateHeight - 0.01, crateDepth - 0.02, {
        at: at(0, crateHeight / 2, 0),
        rotation,
      });

      // 모서리 기둥과 위아래 테두리 띠장. 이 여덟 줄이 있어야 민짜 상자가 아니라
      // 목재 수송 상자로 읽힌다.
      mesh.material('frame');
      for (const [sx, sz] of corners) {
        mesh.box(batten, crateHeight, batten, {
          at: at(
            sx * (crateWidth / 2 - batten / 2),
            crateHeight / 2,
            sz * (crateDepth / 2 - batten / 2)
          ),
          rotation,
        });
      }
      for (const ry of [batten / 2, crateHeight - batten / 2]) {
        for (const sz of [1, -1]) {
          mesh.box(crateWidth, batten, batten, {
            at: at(0, ry, sz * (crateDepth / 2 - batten / 2)),
            rotation,
          });
        }
        for (const sx of [1, -1]) {
          mesh.box(batten, batten, crateDepth - batten * 2, {
            at: at(sx * (crateWidth / 2 - batten / 2), ry, 0),
            rotation,
          });
        }
      }

      mesh.material('warning');
      mesh.box(0.006, labelH, labelD, {
        at: at(crateWidth / 2 + 0.004, crateHeight * 0.55, 0),
        rotation,
      });

      // 뚜껑은 맨 위 상자에만. 아래 상자의 뚜껑은 다음 상자 바닥에 완전히 가린다.
      if (i === stack - 1) {
        mesh.material('frame');
        mesh.box(crateWidth + 0.02, 0.02, crateDepth + 0.02, {
          at: at(0, crateHeight + 0.01, 0),
          rotation,
        });
      }
    }

    return mesh.finish();
  },
};

export default cratePallet;
