import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {appendEndEffector} from '@/lib/twin/parametric/builders/end-effector';
import {bool, num} from '@/lib/twin/parametric/builders/shared';

const RAD = Math.PI / 180;

/**
 * 컬럼&붐 용접 매니퓰레이터(SAW·EGW 자동 용접장치).
 *
 * 도면의 파란 구조물이다. 컬럼을 타고 오르내리는 캐리지에 붐이 물려 있고, 붐이
 * 앞뒤로 신축하며 끝의 헤드가 용접한다. 컬럼 머리에서 선회하므로 한 자리에서
 * 여러 이음을 잡는다.
 *
 * 승강은 크레인 `hoist` 와 **같은 방향**이다 — 값이 커질수록 내려간다. 축 방향을
 * 빌더마다 뒤집으면 현장 태그를 그대로 물렸을 때 붐이 반대로 움직인다.
 */
const weldingColumnBoom: ParametricBuilder = {
  id: 'welding-column-boom',
  nameKey: 'weldingColumnBoom',
  category: 'machine',
  tags: ['welding', 'manipulator', 'boom', 'saw', 'column', 'shipbuilding'],
  anim: [
    {name: 'slew', kind: 'joint'},
    {name: 'boomLift', kind: 'lift'},
    {name: 'boomExtend', kind: 'lift'},
  ],
  params: {
    columnHeight: {
      kind: 'number',
      labelKey: 'columnHeight',
      default: 4,
      min: 2,
      max: 9,
      step: 0.1,
      unit: 'm',
    },
    boomLength: {
      kind: 'number',
      labelKey: 'boomLength',
      default: 3,
      min: 1,
      max: 7,
      step: 0.1,
      unit: 'm',
    },
    slew: {
      kind: 'number',
      labelKey: 'slew',
      default: 0,
      min: -180,
      max: 180,
      step: 5,
      unit: 'deg',
    },
    boomLift: {
      kind: 'number',
      labelKey: 'boomLift',
      default: 0.4,
      min: 0,
      max: 1,
      step: 0.01,
    },
    boomExtend: {
      kind: 'number',
      labelKey: 'boomExtend',
      default: 0.5,
      min: 0,
      max: 1,
      step: 0.01,
    },
    rails: {kind: 'boolean', labelKey: 'rails', default: true},
  },
  build(params: ParamValues) {
    const columnHeight = num(params.columnHeight, 4);
    const boomLength = num(params.boomLength, 3);
    const slew = num(params.slew, 0) * RAD;
    const boomLift = Math.min(1, Math.max(0, num(params.boomLift, 0.4)));
    const boomExtend = Math.min(1, Math.max(0, num(params.boomExtend, 0.5)));
    const rails = bool(params.rails, true);

    const mesh = new MeshBuilder();

    // 선회 평면 — 붐이 뻗는 방향과 그 옆방향. rotation {y} 를 먹인 로컬 +X/+Z 와
    // 같은 벡터라, 파트는 좌표만 이걸로 잡고 자세는 {y: slew} 로 넘기면 맞는다.
    const dir: Vec3 = [Math.cos(slew), 0, -Math.sin(slew)];
    const side: Vec3 = [Math.sin(slew), 0, Math.cos(slew)];
    const at = (along: number, up: number, lateral = 0): Vec3 => [
      dir[0] * along + side[0] * lateral,
      up,
      dir[2] * along + side[2] * lateral,
    ];

    const railH = rails ? 0.09 : 0;
    const baseY = railH;
    const colW = Math.min(0.62, Math.max(0.32, columnHeight * 0.11));
    const baseH = 0.32;
    const baseTop = baseY + baseH;

    if (rails) {
      // 레일은 붐 방향과 무관하게 +X 로 깔린다 — 선회해도 궤도는 바닥에 고정이다.
      mesh.material('metal');
      for (const z of [0.62, -0.62]) {
        mesh.box(3.4, railH, 0.11, {at: [0, railH / 2, z]});
      }
      for (const z of [0.62, -0.62]) {
        for (const x of [0.62, -0.62]) {
          mesh.cylinder(0.11, 0.11, 0.08, {
            at: [x, railH, z],
            rotation: {x: Math.PI / 2},
            segments: 12,
          });
        }
      }
    }

    // 주행 대차 + 컬럼.
    mesh.material('frame');
    mesh.box(1.7, baseH, 1.5, {at: [0, baseY + baseH / 2, 0]});
    mesh.material('warning');
    mesh.box(1.72, 0.1, 1.52, {at: [0, baseY + baseH - 0.06, 0]});
    mesh.material('frame');
    mesh.box(colW, columnHeight, colW, {at: [0, baseTop + columnHeight / 2, 0]});
    // 컬럼 뒷면 사다리 — 현장의 컬럼에는 반드시 붙어 있다.
    mesh.material('metal');
    const rungs = Math.min(24, Math.max(2, Math.floor(columnHeight / 0.35)));
    for (let i = 1; i <= rungs; i++) {
      mesh.box(0.28, 0.03, 0.03, {
        at: at(-colW / 2 - 0.14, baseTop + (columnHeight * i) / (rungs + 1)),
        rotation: {y: slew},
      });
    }
    mesh.material('frame');
    mesh.box(colW + 0.1, 0.09, colW + 0.1, {
      at: [0, baseTop + columnHeight + 0.045, 0],
    });

    // 승강 캐리지 — 행정의 양 끝은 컬럼 안에 머문다.
    const carH = Math.max(0.5, colW * 1.3);
    const lowY = baseTop + carH * 0.6;
    const highY = baseTop + columnHeight - carH * 0.7;
    const carY = highY - boomLift * Math.max(0, highY - lowY);

    mesh.material('accent');
    mesh.box(colW + 0.22, carH, colW + 0.22, {at: [0, carY, 0]});
    mesh.material('metal');
    mesh.cylinder(0.13, 0.13, 0.3, {
      at: at(-colW / 2 - 0.24, carY + carH * 0.2),
      rotation: {y: slew, z: Math.PI / 2},
      segments: 12,
    });

    // 붐 — 고정단(외통) 안에서 내통이 밀려 나온다. 도달은 신축에 비례한다.
    const boomH = Math.max(0.22, colW * 0.62);
    const outerLen = boomLength * 0.62;
    const reach = boomLength * (0.55 + 0.45 * boomExtend);
    const rootOffset = colW / 2 + 0.12;

    mesh.material('frame');
    mesh.box(outerLen, boomH, boomH, {
      at: at(rootOffset + outerLen / 2, carY),
      rotation: {y: slew},
    });
    mesh.material('metal');
    mesh.box(reach - outerLen * 0.35, boomH * 0.76, boomH * 0.76, {
      at: at(rootOffset + outerLen * 0.35 + (reach - outerLen * 0.35) / 2, carY),
      rotation: {y: slew},
    });

    // 뒤쪽 균형추 — 붐이 길수록 커진다. 없으면 컬럼이 앞으로 넘어질 물건으로 읽힌다.
    mesh.material('frame');
    mesh.box(Math.min(0.9, boomLength * 0.26), boomH * 1.1, boomH * 1.3, {
      at: at(-rootOffset - Math.min(0.45, boomLength * 0.13), carY),
      rotation: {y: slew},
    });

    // 헤드 — 와이어 릴과 플럭스 호퍼, 그리고 아래를 보는 토치.
    const tipAlong = rootOffset + reach;
    mesh.material('accent');
    mesh.box(0.34, 0.3, 0.34, {at: at(tipAlong, carY), rotation: {y: slew}});
    mesh.material('metal');
    mesh.cylinder(0.24, 0.24, 0.14, {
      at: at(tipAlong - 0.3, carY + boomH * 0.6 + 0.24),
      rotation: {y: slew, z: Math.PI / 2},
      segments: 14,
    });
    // 플럭스 호퍼(원뿔) — SAW 장치를 다른 매니퓰레이터와 갈라 보이게 하는 부분이다.
    mesh.material('frame');
    mesh.cylinder(0.2, 0.06, 0.34, {
      at: at(tipAlong + 0.12, carY + 0.32),
      rotation: {y: slew},
      segments: 14,
    });

    // 토치는 공용 엔드 이펙터를 그대로 쓴다. 옆방향(lateral)은 붐 방향이라,
    // 자세는 {x: π}(아래 보기) 뒤에 {y: slew}(선회)를 얹으면 그대로 맞는다.
    appendEndEffector(mesh, 'welder', {
      at: at(tipAlong, carY - 0.15),
      forward: [0, -1, 0],
      lateral: dir,
      rotation: {x: Math.PI, y: slew},
      scale: 1.4,
    });

    return mesh.finish();
  },
};

export default weldingColumnBoom;
