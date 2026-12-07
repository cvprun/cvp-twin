import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {int, num} from '@/lib/twin/parametric/builders/shared';

/**
 * 천장 트롤리 컨베이어.
 *
 * 도장·조립 라인에서 부품을 매달아 나르는 설비다. 레일은 머리 위에 있고 짐은
 * 행어에 매달려 작업 높이(≈ 1 m)로 내려온다 — 캔버스의 흐름 표시자가 노드
 * 기준 y = 1.0 에 놓이므로, 행어 고리를 그 높이에 맞추면 표시자가 곧 매달린
 * 부품처럼 흐른다. 캔버스를 고치지 않고 규약에 맞춘 것이다.
 */
const overheadConveyor: ParametricBuilder = {
  id: 'overhead-conveyor',
  nameKey: 'overheadConveyor',
  category: 'conveyor',
  tags: ['conveyor', 'overhead', 'trolley', 'monorail', 'paint'],
  anim: [{name: 'speed', kind: 'beltScroll'}],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 8,
      min: 3,
      max: 30,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 2.6,
      min: 2,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    hangers: {kind: 'integer', labelKey: 'hangers', default: 5, min: 2, max: 14},
  },
  build(params: ParamValues) {
    const length = num(params.length, 8);
    const railY = num(params.height, 2.6);
    const hangers = Math.min(14, int(params.hangers, 5));

    const hx = length / 2;
    const postW = 0.12;
    const beamH = 0.22;
    // 행어 고리가 닿는 높이. 흐름 표시자와 같은 자리다.
    const carrierY = 1;

    const mesh = new MeshBuilder();

    // 지지 기둥 — 바닥에서 레일까지. 이 기둥이 없으면 레일이 허공에 뜬다.
    const posts = Math.max(2, Math.round(length / 3.5) + 1);
    mesh.material('frame');
    for (let i = 0; i < posts; i++) {
      const x = -hx + 0.2 + (i * (length - 0.4)) / (posts - 1);
      mesh.box(postW, railY - beamH / 2, postW, {
        at: [x, (railY - beamH / 2) / 2, 0],
      });
      mesh.material('metal');
      mesh.box(postW * 2.2, 0.03, postW * 2.2, {at: [x, 0.015, 0]});
      // 브래킷 — 기둥 머리에서 레일을 잡는다.
      mesh.box(postW * 1.6, 0.06, 0.24, {at: [x, railY - beamH * 0.75, 0]});
      mesh.material('frame');
    }

    // I 형 레일 — 상·하 플랜지와 웨브. 트롤리 바퀴가 하부 플랜지를 탄다.
    mesh.material('metal');
    mesh.box(length, 0.05, 0.18, {at: [0, railY + beamH / 2 - 0.025, 0]});
    mesh.box(length, beamH - 0.1, 0.05, {at: [0, railY, 0]});
    mesh.box(length, 0.05, 0.22, {at: [0, railY - beamH / 2 + 0.025, 0]});

    // 행어 — 트롤리 + 수직 로드 + 고리. 등간격으로 달린다.
    const drop = railY - beamH / 2 - carrierY;
    for (let i = 0; i < hangers; i++) {
      const x = -hx + (length * (i + 0.5)) / hangers;
      mesh.material('metal');
      // 트롤리 바디와 바퀴 두 개.
      mesh.box(0.16, 0.08, 0.1, {at: [x, railY - beamH / 2 - 0.02, 0]});
      for (const dx of [-0.05, 0.05]) {
        mesh.cylinder(0.035, 0.035, 0.04, {
          at: [x + dx, railY - beamH / 2 + 0.01, 0.07],
          rotation: {x: Math.PI / 2},
          segments: 8,
        });
      }
      mesh.cylinder(0.018, 0.018, drop, {
        at: [x, carrierY + drop / 2, 0],
        segments: 8,
      });
      // 고리 — 부품이 걸리는 자리라 눈에 띄어야 한다.
      mesh.material('accent');
      mesh.arcBand(0.05, 0.075, 0.02, 300, {
        at: [x, carrierY, 0],
        rotation: {x: Math.PI / 2},
        segments: 14,
      });
    }

    // 레일 끝단 스토퍼.
    mesh.material('warning');
    for (const sx of [1, -1]) {
      mesh.box(0.05, beamH * 0.8, 0.24, {
        at: [sx * (hx - 0.025), railY, 0],
      });
    }

    return mesh.finish();
  },
};

export default overheadConveyor;
