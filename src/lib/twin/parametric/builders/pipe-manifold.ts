import {MeshBuilder} from '@/lib/twin/parametric/mesh';
import type {ParametricBuilder, ParamValues, Vec3} from '@/lib/twin/parametric/types';

import {bool, int, num} from '@/lib/twin/parametric/builders/shared';
import {
  ALONG_MINUS_X,
  ALONG_PLUS_X,
  dishedHead,
  nozzle,
  saddle,
  tube,
} from '@/lib/twin/parametric/builders/vessel';

/**
 * 배관 헤더(매니폴드).
 *
 * 굵은 헤더 하나에서 가지가 여러 갈래로 나간다. 유틸리티 스테이션·분배기·소방
 * 헤더가 전부 이 모양이라, 가짓수와 방향만 바꾸면 대부분의 자리를 덮는다.
 *
 * 가지는 위(+Y) 또는 옆(+Z)으로 나간다. 아래로 내보내지 않는 이유는 바닥 규약
 * 때문이 아니라 실물이 그렇기 때문이다 — 드레인이 아니면 헤더 아래로는 뽑지 않는다.
 */
const pipeManifold: ParametricBuilder = {
  id: 'pipe-manifold',
  nameKey: 'pipeManifold',
  category: 'infrastructure',
  tags: ['pipe', 'manifold', 'header', 'process', 'plant', 'utility'],
  params: {
    length: {
      kind: 'number',
      labelKey: 'length',
      default: 3,
      min: 1,
      max: 10,
      step: 0.1,
      unit: 'm',
    },
    diameter: {
      kind: 'number',
      labelKey: 'diameter',
      default: 0.4,
      min: 0.1,
      max: 1.2,
      step: 0.05,
      unit: 'm',
    },
    branches: {kind: 'integer', labelKey: 'branches', default: 4, min: 2, max: 8},
    branchDiameter: {
      kind: 'number',
      labelKey: 'branchDiameter',
      default: 0.15,
      min: 0.05,
      max: 0.5,
      step: 0.01,
      unit: 'm',
    },
    elevation: {
      kind: 'number',
      labelKey: 'elevation',
      default: 1.2,
      min: 0.3,
      max: 5,
      step: 0.1,
      unit: 'm',
    },
    branchUp: {kind: 'boolean', labelKey: 'branchUp', default: true},
  },
  build(params: ParamValues) {
    const length = num(params.length, 3);
    const diameter = num(params.diameter, 0.4);
    const branches = Math.min(8, int(params.branches, 4));
    const branchDiameter = Math.min(num(params.branchDiameter, 0.15), diameter * 0.85);
    const elevation = num(params.elevation, 1.2);
    const branchUp = bool(params.branchUp, true);

    const mesh = new MeshBuilder();
    const r = diameter / 2;
    const br = branchDiameter / 2;
    const axisY = Math.max(elevation, r + 0.35);
    const shellLen = length * 0.86;
    const hx = shellLen / 2;

    // 헤더 동체와 양 끝 접시형 헤드. 헤드가 있어야 관이 아니라 용기로 읽힌다.
    mesh.material('metal');
    tube(mesh, {at: [0, axisY, 0], length: shellLen, radius: r, wall: r * 0.12});
    for (const [x, rotation] of [
      [hx, ALONG_PLUS_X],
      [-hx, ALONG_MINUS_X],
    ] as const) {
      dishedHead(mesh, {
        at: [x, axisY, 0],
        radius: r,
        rotation,
        material: 'metal',
      });
    }

    // 가지 — 위 또는 옆. 각 가지는 노즐 + 짧은 관 + 차단 밸브 손잡이로 끝난다.
    const step = shellLen / branches;
    const neck = Math.max(0.12, br * 2.2);
    for (let i = 0; i < branches; i++) {
      const x = -hx + step * (i + 0.5);
      const root: Vec3 = branchUp ? [x, axisY + r * 0.92, 0] : [x, axisY, r * 0.92];
      // {x: π/2} 가 로컬 +Y 를 +Z 로 보낸다. 부호를 뒤집으면 가지가 반대쪽
      // (계기 면)으로 나가 압력계를 뚫는다.
      const rotation = branchUp ? undefined : {x: Math.PI / 2};
      nozzle(mesh, {at: root, rotation, radius: br, length: neck});

      // 가지 밸브 — 몸통 + 손잡이. 매니폴드는 가지마다 잠글 수 있어야 매니폴드다.
      const stem = neck + br * 0.6;
      const bodyAt: Vec3 = branchUp
        ? [x, root[1] + stem, 0]
        : [x, axisY, root[2] + stem];
      mesh.material('accent');
      mesh.cylinder(br * 1.5, br * 1.5, br * 1.6, {
        at: bodyAt,
        rotation,
        segments: 12,
      });
      mesh.material('frame');
      mesh.box(br * 3.4, br * 0.3, br * 0.5, {
        at: branchUp ? [x, bodyAt[1] + br * 1.2, 0] : [x, axisY + br * 1.2, bodyAt[2]],
      });
    }

    // 안장 지지 둘 — 헤더는 스스로 서지 못한다.
    for (const sign of [1, -1]) {
      saddle(mesh, {
        x: sign * hx * 0.62,
        axisY,
        radius: r,
        width: Math.max(0.14, r * 0.5),
      });
    }
    // 압력계 — 헤더에는 반드시 하나 붙는다. 어느 쪽이 계기 면인지도 정해 준다.
    mesh.material('metal');
    mesh.cylinder(br * 0.4, br * 0.4, 0.1, {
      at: [-hx + 0.12, axisY, -(r + 0.05)],
      rotation: {x: Math.PI / 2},
      segments: 10,
    });
    mesh.material('glass');
    mesh.cylinder(br * 0.9, br * 0.9, 0.04, {
      at: [-hx + 0.12, axisY, -(r + 0.12)],
      rotation: {x: Math.PI / 2},
      segments: 12,
    });

    return mesh.finish();
  },
};

export default pipeManifold;
