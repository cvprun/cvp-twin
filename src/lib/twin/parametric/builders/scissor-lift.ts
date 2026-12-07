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
    const hl = length / 2;
    const hw = width / 2;

    const mesh = new MeshBuilder();

    // 베이스 프레임 — 속이 빈 ㄷ 형강 테두리. 통짜 상자로 두면 링크가 판 위에 얹힌 장난감처럼 보인다. 앞뒤를 잇는
    // 가로대 둘과 링크 롤러가 구르는 레일이 안에 보인다.
    const chan = Math.min(0.1, width * 0.1);
    mesh.material('steel');
    for (const sz of [1, -1]) {
      mesh.bevelBox(length, baseH, chan, {
        at: [0, baseH / 2, sz * (hw - chan / 2)],
        bevel: 0.01,
      });
    }
    for (const sx of [1, -1]) {
      mesh.box(chan, baseH * 0.8, width - chan * 2, {
        at: [sx * (hl - chan / 2), baseH * 0.4, 0],
      });
    }
    mesh.box(length - chan * 2, 0.03, width - chan * 2, {at: [0, 0.015, 0]});
    for (const z of [railZ, -railZ]) {
      mesh.box(length * 0.9, 0.02, 0.07, {at: [0, baseH - 0.01, z], material: 'metal'});
    }
    // 유압 동력 장치 — 베이스 한쪽 끝, 링크가 내려와도 닿지 않는 가운데에 작은 함과 모터.
    const packW = Math.min(0.3, width * 0.3);
    mesh.box(Math.min(0.22, length * 0.12), baseH * 0.6, packW, {
      at: [-hl + chan + Math.min(0.11, length * 0.06), baseH * 0.3 + 0.03, 0],
      material: 'housing',
    });

    // X 링크 두 단 × 양쪽. 한 단마다 바 둘이 중점에서 교차한다.
    for (let stageIndex = 0; stageIndex < 2; stageIndex++) {
      const y0 = baseH + stageIndex * stage;
      for (const z of [railZ, -railZ]) {
        // 안쪽 바와 바깥쪽 바가 같은 평면에 있으면 겹쳐 하나로 보인다. 두께만큼 비켜 둔다.
        for (const sign of [1, -1]) {
          mesh.box(linkLen, linkW, linkT, {
            at: [0, y0 + stage / 2, z + sign * Math.sign(z) * linkT * 0.55],
            rotation: {z: sign * linkAngle},
            material: 'accent',
          });
        }
        // 교차 피벗.
        mesh.cylinder(0.03, 0.03, linkT * 3, {
          at: [0, y0 + stage / 2, z],
          rotation: {x: Math.PI / 2},
          segments: 8,
          material: 'chrome',
        });
      }
    }
    // 좌우 링크를 잇는 가로 축 — 단과 단이 만나는 피벗 자리마다. 맨 아래 축 끝의 롤러가 레일 위를 구른다.
    for (let level = 0; level <= 2; level++) {
      for (const x of [-halfSpan, halfSpan]) {
        mesh.cylinder(0.025, 0.025, railZ * 2 + linkT * 2.4, {
          at: [x, baseH + level * stage, 0],
          rotation: {x: Math.PI / 2},
          segments: 8,
          caps: false,
          material: 'steel',
        });
      }
    }
    for (const sz of [1, -1]) {
      mesh.cylinder(0.04, 0.04, 0.03, {
        at: [halfSpan, baseH + 0.01, sz * (railZ - linkT * 1.6)],
        rotation: {x: Math.PI / 2},
        segments: 10,
        material: 'rubber',
      });
    }

    // 유압 실린더 — 아래 단 안쪽에 비스듬히 걸린다. 시저 리프트가 무엇으로
    // 올라가는지 보여 주는 파트다. 굵은 통과 가는 크롬 로드로 나눠야 실린더로 읽힌다.
    const cylFrom: [number, number, number] = [-halfSpan * 0.7, baseH + 0.04, 0];
    const cylTo: [number, number, number] = [halfSpan * 0.5, baseH + stage * 0.85, 0];
    const cylMid: [number, number, number] = [
      cylFrom[0] + (cylTo[0] - cylFrom[0]) * 0.55,
      cylFrom[1] + (cylTo[1] - cylFrom[1]) * 0.55,
      0,
    ];
    mesh.cylinderBetween(cylFrom, cylMid, 0.055, {segments: 12, material: 'steel'});
    mesh.cylinderBetween(cylMid, cylTo, 0.028, {
      segments: 10,
      caps: false,
      material: 'chrome',
    });

    // 상판 — 짙은 틀 위의 줄무늬 철판, 그 아래 레일. 가장자리는 노랑/검정 경고 띠를 두른다 — 손발이 끼는
    // 자리라 현장에서도 칠해져 있다. 상판 안쪽으로 정확히 맞춰, 발자국이 상판 치수를 넘지 않게 한다.
    const deckTop = deckY + deckT;
    mesh.bevelBox(length - 0.008, deckT * 0.75, width - 0.008, {
      at: [0, deckY + deckT * 0.375, 0],
      bevel: 0.012,
      material: 'steel',
    });
    mesh.box(length - 0.03, deckT * 0.25, width - 0.03, {
      at: [0, deckTop - deckT * 0.125, 0],
      material: 'metal',
    });
    for (const z of [railZ, -railZ]) {
      mesh.box(length * 0.96, 0.05, 0.06, {
        at: [0, deckY - 0.025, z],
        material: 'steel',
      });
    }
    const stripeH = deckT * 0.4;
    const stripeY = deckY + deckT * 0.35;
    for (const [axis, span, sign] of [
      ['x', width, 1],
      ['x', width, -1],
      ['z', length, 1],
      ['z', length, -1],
    ] as const) {
      const count = Math.max(3, Math.round(span / 0.2));
      const w = (span - 0.06) / count;
      for (let i = 0; i < count; i++) {
        const t = -(span - 0.06) / 2 + w * (i + 0.5);
        mesh.box(axis === 'x' ? 0.004 : w, stripeH, axis === 'x' ? w : 0.004, {
          at:
            axis === 'x'
              ? [sign * (hl - 0.002), stripeY, t]
              : [t, stripeY, sign * (hw - 0.002)],
          material: i % 2 ? 'rubber' : 'warning',
        });
      }
    }

    return mesh.finish();
  },
};

export default scissorLift;
