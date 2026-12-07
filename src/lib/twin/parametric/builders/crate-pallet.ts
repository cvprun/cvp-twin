import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {euroPallet} from '@/lib/twin/parametric/builders/pallet';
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
      euroPallet(mesh, {
        length: Math.max(1.2, crateWidth + 0.08),
        width: Math.max(0.8, crateDepth + 0.08),
        height: palletH,
      });
    }

    // 띠장 굵기는 작은 상자에서도 몸통을 삼키지 않도록 세 변 모두로 제한한다.
    const batten = Math.min(
      0.055,
      crateHeight * 0.18,
      crateWidth * 0.14,
      crateDepth * 0.14
    );
    const battenT = 0.018;
    const labelH = Math.min(0.14, crateHeight * 0.32);
    const labelD = Math.min(0.2, crateDepth * 0.36);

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
      const hw = crateWidth / 2;
      const hd = crateDepth / 2;

      // 합판 몸통은 띠장 두께만큼 안으로 들인다 — 띠장이 면 위로 도드라져야 상자 모서리가 읽힌다.
      mesh.material('wood');
      mesh.box(crateWidth - battenT * 2, crateHeight - 0.01, crateDepth - battenT * 2, {
        at: at(0, crateHeight / 2, 0),
        rotation,
      });

      // 모서리 기둥과 위아래 테두리 띠장. 이 여덟 줄이 있어야 민짜 상자가 아니라
      // 목재 수송 상자로 읽힌다.
      for (const [sx, sz] of corners) {
        mesh.box(batten, crateHeight, batten, {
          at: at(sx * (hw - batten / 2), crateHeight / 2, sz * (hd - batten / 2)),
          rotation,
        });
      }
      for (const ry of [batten / 2, crateHeight - batten / 2]) {
        for (const sz of [1, -1]) {
          mesh.box(crateWidth - batten * 2, batten, battenT, {
            at: at(0, ry, sz * (hd - battenT / 2)),
            rotation,
          });
        }
        for (const sx of [1, -1]) {
          mesh.box(battenT, batten, crateDepth - batten * 2, {
            at: at(sx * (hw - battenT / 2), ry, 0),
            rotation,
          });
        }
      }

      // 면마다 사선 버팀대. 수송 상자를 크레이트로 알아보게 하는 Z 자 짜임이다. 모서리 띠장 안쪽 칸의 대각을
      // 잇고, 몸통 면에 붙여 띠장과 같은 면에 서게 한다.
      const spanW = crateWidth - batten * 2;
      const spanD = crateDepth - batten * 2;
      const spanH = crateHeight - batten * 2;
      const brace = batten * 0.8;
      // 긴 면의 버팀대는 정면에서 보면 몸통과 법선이 같아 묻힌다. 모서리를 깎아 빛이 맺히게 한다.
      for (const sz of [1, -1]) {
        const angle = Math.atan2(spanH, spanW);
        mesh.bevelBox(Math.hypot(spanW, spanH) - brace * 0.5, brace, battenT * 1.4, {
          at: at(0, crateHeight / 2, sz * (hd - battenT * 0.7)),
          rotation: {y: yaw, z: sz * angle},
          bevel: battenT * 0.5,
        });
      }
      for (const sx of [1, -1]) {
        const angle = Math.atan2(spanH, spanD);
        mesh.box(battenT * 0.9, brace, Math.hypot(spanD, spanH) - brace * 0.5, {
          at: at(sx * (hw - battenT / 2), crateHeight / 2, 0),
          rotation: {y: yaw, x: sx * angle},
        });
      }

      // 선적 라벨 — 흰 종이에 바코드 띠. 버팀대가 지나가지 않는 위쪽 칸에 붙인다.
      const labelY = crateHeight - batten - labelH / 2 - 0.02;
      const labelZ = Math.min(hd - batten - labelD / 2, spanD * 0.22);
      mesh.material('paint');
      mesh.box(0.004, labelH, labelD, {
        at: at(hw - battenT + 0.002, labelY, labelZ),
        rotation,
      });
      mesh.material('rubber');
      mesh.box(0.004, labelH * 0.22, labelD * 0.7, {
        at: at(hw - battenT + 0.003, labelY - labelH * 0.2, labelZ),
        rotation,
      });

      // 뚜껑은 맨 위 상자에만. 아래 상자의 뚜껑은 다음 상자 바닥에 완전히 가린다.
      if (i === stack - 1) {
        mesh.material('wood');
        mesh.box(crateWidth + 0.02, 0.02, crateDepth + 0.02, {
          at: at(0, crateHeight + 0.01, 0),
          rotation,
        });
        // 뚜껑을 누르는 가로 띠장 두 줄 — 위에서 내려다보는 창고 뷰에서 상자가 민판으로 보이지 않게 한다.
        for (const sx of [1, -1]) {
          mesh.box(batten, battenT, crateDepth, {
            at: at(sx * crateWidth * 0.28, crateHeight + 0.02 + battenT / 2, 0),
            rotation,
          });
        }
      }
    }

    return mesh.finish();
  },
};

export default cratePallet;
