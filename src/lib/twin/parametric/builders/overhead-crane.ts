import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues} from '@/lib/twin/parametric/types';

import {num} from '@/lib/twin/parametric/builders/shared';

/**
 * 천장 주행 크레인(EOT).
 *
 * gantry-crane 과 달리 **런웨이(주행 레일과 그것을 받치는 기둥)를 포함**한다 —
 * 갠트리는 다리로 바닥에 서지만 천장 크레인은 건물에 매달리는 설비라, 런웨이가
 * 없으면 씬에 놓는 순간 허공에 뜬다.
 *
 * 세 축을 전부 `lift`(0..1 행정)로 선언한 이유: `travel` 은 **노드 전체**를 옮기는
 * 채널이라 런웨이까지 함께 끌려간다. 파라미터를 덮는 방식이면 크레인만 움직인다.
 * 축의 물리적 방향이 아니라 "0..1 행정을 데이터가 정한다"가 이 채널 종류의 뜻이다.
 */
const overheadCrane: ParametricBuilder = {
  id: 'overhead-crane',
  nameKey: 'overheadCrane',
  category: 'vehicle',
  tags: ['crane', 'overhead', 'eot', 'bridge', 'lifting'],
  anim: [
    {name: 'bridge', kind: 'lift'},
    {name: 'trolley', kind: 'lift'},
    {name: 'hoist', kind: 'lift'},
  ],
  params: {
    span: {
      kind: 'number',
      labelKey: 'span',
      default: 12,
      min: 4,
      max: 30,
      step: 0.5,
      unit: 'm',
    },
    runway: {
      kind: 'number',
      labelKey: 'runway',
      default: 16,
      min: 6,
      max: 60,
      step: 0.5,
      unit: 'm',
    },
    height: {
      kind: 'number',
      labelKey: 'height',
      default: 7,
      min: 3.5,
      max: 14,
      step: 0.5,
      unit: 'm',
    },
    bridge: {
      kind: 'number',
      labelKey: 'bridge',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    trolley: {
      kind: 'number',
      labelKey: 'trolleyPos',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    hoist: {
      kind: 'number',
      labelKey: 'hoist',
      default: 0.3,
      min: 0,
      max: 1,
      step: 0.01,
    },
  },
  build(params: ParamValues) {
    const span = num(params.span, 12);
    const runway = num(params.runway, 16);
    const railY = num(params.height, 7);
    const bridge = Math.min(1, Math.max(0, num(params.bridge, 0.5)));
    const trolley = Math.min(1, Math.max(0, num(params.trolley, 0.5)));
    const hoist = Math.min(1, Math.max(0, num(params.hoist, 0.3)));

    const hx = runway / 2;
    const hz = span / 2;
    const colW = Math.min(0.45, railY * 0.07);
    const railH = 0.45;
    const girderH = Math.max(0.5, span * 0.06);
    const girderY = railY + railH + girderH / 2;

    const mesh = new MeshBuilder();

    // 런웨이 기둥 — 양쪽 열. 건물 기둥에 붙는 브래킷 대신 독립 기둥으로 두면
    // 벽이 없는 씬에도 그대로 놓을 수 있다.
    const cols = Math.max(2, Math.round(runway / 6) + 1);
    mesh.material('frame');
    for (let i = 0; i < cols; i++) {
      const x = -hx + (i * runway) / (cols - 1);
      for (const z of [hz, -hz]) {
        mesh.box(colW, railY, colW * 0.9, {at: [x, railY / 2, z]});
        mesh.material('metal');
        mesh.box(colW * 2, 0.06, colW * 2, {at: [x, 0.03, z]});
        // 브래킷 — 기둥 머리에서 런웨이 빔을 받는다.
        mesh.box(colW * 1.6, 0.14, colW * 1.8, {at: [x, railY - 0.07, z]});
        mesh.material('frame');
      }
    }

    // 런웨이 빔과 그 위의 레일.
    mesh.material('frame');
    for (const z of [hz, -hz]) {
      mesh.box(runway, railH, colW * 0.8, {at: [0, railY + railH / 2, z]});
      mesh.material('metal');
      mesh.box(runway, 0.08, 0.12, {at: [0, railY + railH + 0.04, z]});
      mesh.material('frame');
    }

    // 브리지 거더 — 런웨이를 따라 bridge 행정만큼 이동한다. 두 줄(복거더)이
    // 실물이고, 그 사이를 트롤리가 탄다.
    const bridgeX = -hx + 0.9 + bridge * (runway - 1.8);
    const girderGap = Math.max(0.5, span * 0.05);
    mesh.material('accent');
    for (const dx of [girderGap / 2, -girderGap / 2]) {
      mesh.box(0.3, girderH, span + colW, {at: [bridgeX + dx, girderY, 0]});
    }
    // 엔드 트럭 — 거더 양 끝에서 레일을 무는 부분.
    mesh.material('metal');
    for (const z of [hz, -hz]) {
      mesh.box(1.4, 0.34, 0.3, {at: [bridgeX, railY + railH + 0.2, z]});
      for (const dx of [-0.5, 0.5]) {
        mesh.cylinder(0.13, 0.13, 0.1, {
          at: [bridgeX + dx, railY + railH + 0.1, z],
          rotation: {x: Math.PI / 2},
          segments: 10,
        });
      }
    }

    // 트롤리 — 거더 위를 Z 방향으로 탄다.
    const trolleyZ = -hz * 0.86 + trolley * (span * 0.86);
    mesh.material('accent');
    mesh.box(girderGap + 0.7, 0.42, 1.1, {
      at: [bridgeX, girderY + girderH / 2 + 0.21, trolleyZ],
    });
    // 호이스트 드럼.
    mesh.material('metal');
    mesh.cylinder(0.22, 0.22, 0.8, {
      at: [bridgeX, girderY + girderH / 2 + 0.42, trolleyZ],
      rotation: {z: Math.PI / 2},
      segments: 12,
    });

    // 후크 블록과 와이어 — 인양 높이는 거더 아래에서 바닥 여유까지.
    const hookTop = girderY - girderH / 2;
    const hookLow = 0.6;
    const hookY = hookTop - hoist * (hookTop - hookLow);
    mesh.material('metal');
    for (const dz of [-0.16, 0.16]) {
      mesh.cylinder(0.02, 0.02, hookTop - hookY, {
        at: [bridgeX, (hookTop + hookY) / 2, trolleyZ + dz],
        segments: 6,
      });
    }
    mesh.material('warning');
    mesh.box(0.44, 0.3, 0.5, {at: [bridgeX, hookY - 0.15, trolleyZ]});
    mesh.material('metal');
    mesh.arcBand(0.1, 0.16, 0.07, 280, {
      at: [bridgeX, hookY - 0.42, trolleyZ],
      rotation: {x: Math.PI / 2},
      segments: 14,
    });

    return mesh.finish();
  },
};

export default overheadCrane;
