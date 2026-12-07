import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 회전 테이블(컨베이어 방향 전환).
 *
 * 라인이 90°·180° 꺾이는 자리에서 짐을 통째로 돌려 보내는 설비다. 각도를
 * `spin`(연속 회전)이 아니라 **`joint`(목표 각)** 로 선언한 이유는 둘이다 —
 * 뷰어의 애니메이션 계층이 `spin` 을 소비하지 않고, 실물 PLC 도 "몇 도로
 * 돌려라"를 보내지 "몇 rpm 으로 돌아라"를 보내지 않는다.
 */
const turntable: ParametricBuilder = {
  id: 'turntable',
  nameKey: 'turntable',
  category: 'conveyor',
  tags: ['turntable', 'transfer', 'rotate', 'conveyor', 'diverter'],
  anim: [{name: 'angle', kind: 'joint'}],
  params: {
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 1.4,
      min: 0.6,
      max: 3,
      step: 0.1,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 0.8,
      min: 0.3,
      max: 1.5,
      step: 0.05,
      unit: 'm',
    },
    angle: {
      kind: 'number',
      labelKey: 'angle',
      default: 0,
      min: 0,
      max: 360,
      step: 5,
      unit: 'deg',
    },
  },
  build(params: ParamValues) {
    const diameter = num(params.diameter, 1.4);
    const height = num(params.height, 0.8);
    const angle = num(params.angle, 0) * RAD;

    const r = diameter / 2;
    const deckT = 0.06;
    const deckY = height - deckT / 2;
    const baseH = height - deckT - 0.08;

    const mesh = new MeshBuilder();

    // 베이스 — 바닥 플레이트와 원통 페데스탈, 그리고 구동 기어박스.
    mesh.material('frame');
    mesh.cylinder(r * 0.55, r * 0.62, 0.06, {
      at: [0, 0.03, 0],
      segments: 20,
    });
    mesh.cylinder(r * 0.34, r * 0.42, baseH, {
      at: [0, 0.06 + baseH / 2, 0],
      segments: 18,
      caps: false,
    });
    mesh.material('metal');
    mesh.box(0.24, 0.26, 0.3, {at: [r * 0.5, 0.06 + baseH * 0.35, 0]});

    // 회전 링(베어링) — 데크와 베이스 사이의 경계. 이것이 있어야 "도는 물건"으로
    // 보인다.
    mesh.cylinder(r * 0.72, r * 0.72, 0.05, {
      at: [0, deckY - deckT / 2 - 0.03, 0],
      segments: 24,
    });

    // 데크와 그 위의 롤러들 — 여기부터 angle 을 따라 함께 돈다.
    mesh.material('accent');
    mesh.cylinder(r, r, deckT, {at: [0, deckY, 0], segments: 28});

    // 짧은 롤러 구간. 롤러 축이 이송 방향과 직각이라, 데크가 돌면 이송 방향이
    // 어디를 향하는지 한눈에 읽힌다.
    const rollerR = 0.05;
    const rollerCount = Math.max(3, Math.round(diameter / 0.22));
    mesh.material('metal');
    for (let i = 0; i < rollerCount; i++) {
      const t = (i + 0.5) / rollerCount;
      const local = -r * 0.9 + t * (r * 1.8);
      // 원판 안에 들어가는 길이로 자른다(현의 길이).
      const half = Math.sqrt(Math.max(0, (r * 0.92) ** 2 - local ** 2));
      if (half < 0.05) {
        continue;
      }
      mesh.cylinder(rollerR, rollerR, half * 2, {
        at: [
          Math.cos(angle) * local,
          deckY + deckT / 2 + rollerR,
          -Math.sin(angle) * local,
        ],
        rotation: {x: Math.PI / 2, y: angle},
        segments: 10,
      });
    }

    // 이송 방향 표시 — 데크 가장자리의 노란 화살촉 두 개. 각도를 읽는 눈금이다.
    mesh.material('warning');
    for (const side of [1, -1]) {
      const dirX = -Math.sin(angle) * side;
      const dirZ = -Math.cos(angle) * side;
      mesh.box(0.16, deckT + 0.01, 0.1, {
        at: [dirX * r * 0.82, deckY + 0.005, dirZ * r * 0.82],
        rotation: {y: angle},
      });
    }

    return mesh.finish();
  },
};

export default turntable;
