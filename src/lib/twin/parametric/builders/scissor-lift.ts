import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 시저 리프트 테이블.
 *
 * 링크 각도를 파라미터로 열지 않는다 — 실물의 조작기는 높이 하나뿐이고,
 * 각도는 거기서 따라 나오는 값이다. 그래서 `raise`(0..1 행정) 하나만 두고
 * X 링크의 각도를 **닫힌식으로 역산**한다: 링크 길이 L 인 한 단의 높이 h 는
 * 밑변 2a 와 L² = (2a)² + h² 로 묶여 있어, a = √(L² − h²)/2 로 바로 떨어진다.
 * 링크를 계산된 끝점 사이에 그리므로 어떤 행정에서도 이음새가 벌어지지 않는다.
 */
const scissorLift: ParametricBuilder = {
  id: 'scissor-lift',
  nameKey: 'scissorLift',
  category: 'machine',
  tags: ['lift', 'scissor', 'table', 'platform', 'ergonomic'],
  anim: [{name: 'raise', kind: 'lift'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 1.6,
      min: 0.8,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    width: {
      kind: 'number',
      labelKey: 'width',
      default: 1,
      min: 0.6,
      max: 2,
      step: 0.05,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 1.6,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    raise: {
      kind: 'number',
      labelKey: 'raise',
      default: 0.4,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const length = num(params.length, 1.6);
    const width = num(params.width, 1);
    const height = num(params.height, 1.6);
    const raise = Math.min(1, Math.max(0, num(params.raise, 0.4)));

    const baseH = 0.16;
    const deckT = 0.12;

    // 링크 길이. 최고 높이는 링크가 얼마나 서느냐로 정해지는데, 눕혔을 때의
    // 밑변이 상판보다 길어질 수는 없다 — 그래서 상판 길이가 도달 높이의 상한을
    // 함께 쥔다. 상판이 짧으면 요청한 height 에 못 미치는데, 그게 실물의 사정이다.
    const linkLen = Math.min((height - baseH - deckT) / 1.9, length * 0.92);
    const stageHigh = linkLen * 0.95;
    const stageLow = linkLen * 0.18;
    const stage = stageLow + raise * (stageHigh - stageLow);
    const halfSpan = Math.sqrt(Math.max(0, linkLen ** 2 - stage ** 2)) / 2;
    const linkAngle = Math.atan2(stage, halfSpan * 2);
    const deckY = baseH + stage * 2;

    const linkT = 0.05;
    const linkW = 0.1;
    const railZ = width / 2 - 0.12;

    const mesh = new MeshBuilder();

    // 베이스 프레임.
    mesh.material('frame');
    mesh.box(length, baseH, width, {at: [0, baseH / 2, 0]});
    mesh.material('metal');
    for (const sx of [1, -1]) {
      mesh.box(0.1, 0.03, width * 0.9, {
        at: [sx * (length / 2 - 0.08), 0.015, 0],
      });
    }

    // X 링크 두 단 × 양쪽. 한 단마다 바 둘이 중점에서 교차한다.
    mesh.material('accent');
    for (let stageIndex = 0; stageIndex < 2; stageIndex++) {
      const y0 = baseH + stageIndex * stage;
      for (const z of [railZ, -railZ]) {
        for (const sign of [1, -1]) {
          mesh.box(linkLen, linkW, linkT, {
            at: [0, y0 + stage / 2, z],
            rotation: {z: sign * linkAngle},
          });
        }
        // 교차 피벗.
        mesh.material('metal');
        mesh.cylinder(0.03, 0.03, linkT * 2.4, {
          at: [0, y0 + stage / 2, z],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
        mesh.material('accent');
      }
      // 좌우 링크를 잇는 가로 축 — 아래·위 피벗 자리에.
      mesh.material('metal');
      for (const [x, y] of [
        [-halfSpan, y0],
        [halfSpan, y0],
      ] as const) {
        mesh.cylinder(0.025, 0.025, railZ * 2 + linkT, {
          at: [x, y, 0],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
      mesh.material('accent');
    }

    // 유압 실린더 — 아래 단 안쪽에 비스듬히 걸린다. 시저 리프트가 무엇으로
    // 올라가는지 보여 주는 파트다.
    const cylLen = Math.hypot(halfSpan * 1.2, stage * 0.8);
    mesh.material('metal');
    mesh.cylinder(0.045, 0.055, cylLen, {
      at: [-halfSpan * 0.1, baseH + stage * 0.45, 0],
      rotation: {z: Math.PI / 2 - Math.atan2(stage * 0.8, halfSpan * 1.2)},
      segments: 10,
    });

    // 상판과 그 아래 레일.
    mesh.material('frame');
    mesh.box(length, deckT, width, {at: [0, deckY + deckT / 2, 0]});
    mesh.material('metal');
    for (const z of [railZ, -railZ]) {
      mesh.box(length * 0.96, 0.05, 0.06, {at: [0, deckY - 0.025, z]});
    }
    // 상판 가장자리 경고 띠 — 손이 끼는 자리라 현장에서도 칠해져 있다.
    // 상판 안쪽으로 정확히 맞춰, 발자국이 상판 치수를 넘지 않게 한다.
    mesh.material('warning');
    for (const sx of [1, -1]) {
      mesh.box(0.05, deckT * 0.5, width, {
        at: [sx * (length / 2 - 0.025), deckY + deckT / 2, 0],
      });
    }

    return mesh.finish();
  },
};

export default scissorLift;
